// The Six Wardstones of Brackenford: a campaign of six one-level dungeons for a party of six, from
// first level to seventh, played one after another out of one town.
//
// Two hundred years ago the wizard Aldous Fenwright bound the Ashen King, a fire-lord out of the deep
// places, under Mount Cinder, and set six wardstones in a ring of standing stones on Brackenford green
// to keep him there. On the dark of the moon the Ashen Hand, a cult that would wake him, stole all six
// and gave each one to a servant to keep, as far apart as they could. Each dungeon is the lair of one of
// those keepers:
//
//   1. The Undercroft, under the town itself: a kobold rat-king and the cult's town priest.
//   2. The Thornwood: a gnoll war-band and the hedge-witch who leads it.
//   3. The Barrow of Aldermere: the old king's dead, raised by the cult's necromancer.
//   4. The Rimefang Caves: an ice-bound cave system, its apes and trolls, and the white dragon Rimefang.
//   5. Castle Varnholt: a traitor knight's castle, garrisoned by ogres and bugbears.
//   6. The Ember Deep, under Mount Cinder: the Ash-Seer herself, at the Ashen King's sleeping place.
//
// The quest is the thread through them. Each keeper carries their wardstone, and each stone, set back in
// its socket in the Wardring, throws a thread of light toward the next one: that is how the party (and
// the town screen's quest track, Sidecar.dungeons) learns where to go next, and the next dungeon opens.
// The town changes as the stones come home: its people have new things to say, and new gifts to give.
//
// Each dungeon's rooms are a lair: the keeper at the end of a spine of rooms that serve them, with short
// branches off it to the creatures that live alongside, a prisoner or two, and a hidden cache.
// The maps are drawn like the Sunstone's (see `draw` in sunstone-source.ts), and every room has a set
// piece: its battlefield on the grid, and its things in the 3D view (module/setpiece.ts).
//
// Treasure is placed by hand. Brought home, with the monsters' XP and the quests', each dungeon makes
// enough for every member of a party of six to gain one level as a fighter does: 2,000 XP from the
// first, 2,000 more from the second, then 4,000, 8,000, 16,000 and 32,000. test/wardstones.test.ts
// checks the sums.
import type { AdventureDocument } from "../../engine/api";
import type { Coins, DungeonSpec, WanderingTable, FeatureSpec, LevelSpec, QuestSpec, TrapSpec, TriggerSpec, ValuableSpec } from "../../engine/bxapi";
import { addDungeon, blankAdventure, customCopy, type Dir, payloadOf } from "../../editor/model";
import { emptySidecar } from "../../module/bxmod";
import type { SetPiece } from "../../module/setpiece";
import type { BxEvent, Condition, Pic, Sidecar, Step } from "../../module/sidecar";
import { cache, draw, enc, type Link, type Room } from "./sunstone-source";

export const WARDSTONES_NAME = "The Six Wardstones of Brackenford";

/** The six dungeons' ids, in the order they're played. */
export const WARD_DUNGEONS = ["undercroft", "thornwood", "barrow", "rimefang", "varnholt", "ember-deep"] as const;
/** Where each stone's light points: the next chapter's dungeon. */
const WARD_TARGETS = ["west, to the Thornwood", "north, to the Barrow of Aldermere", "north, to the Rimefang mountains", "east, to Castle Varnholt", "south, to Mount Cinder"];
/** Each dungeon's one level, by a name of its own for the breadcrumb under the dungeon's. */
const LEVEL_NAMES = ["The tannery drains", "The heart of the wood", "The barrow halls", "The ice caves", "The keep", "Under the mountain"];
/** What each member needs from each dungeon to gain a level, as a fighter: 2,000 XP, then 2,000, 4,000… */
export const WARD_XP_NEEDED = [2000, 2000, 4000, 8000, 16000, 32000];

/** The engine's monster templates the module copies for its named foes, by id, and a gear item for its own items. */
export type Templates = Record<string, Record<string, unknown>> & { gear: Record<string, unknown> };
/** The engine monsters the module's named foes are copied from. */
export const WARD_TEMPLATES = ["kobold", "acolyte", "gnoll", "medium", "wight", "troll", "white_dragon", "veteran_3", "ogre"] as const;

// ---- Building blocks --------------------------------------------------------------------------

const coins = (c: Partial<Coins> = {}): Coins => ({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...c });
const gem = (name: string, value_gp: number): ValuableSpec => ({ id: "", kind: "gem", name, phrase: "", value_gp, weight_coins: 0 });
const jewel = (name: string, value_gp: number, weight_coins = 10, phrase = ""): ValuableSpec => ({ id: "", kind: "jewellery", name, phrase, value_gp, weight_coins });
const gems = (n: number, name: string, value_gp: number) => Array.from({ length: n }, () => gem(name, value_gp));
const say = (npc: string, text: string): Step => ({ do: "say", npc, text });
const text = (t: string, title?: string, pic?: Pic): Step => ({ do: "text", text: t, ...(title ? { title } : {}), ...(pic ? { pic } : {}) });
const flag = (key: string, value: string | number | boolean = true): Step => ({ do: "flag", key, value });
const journal = (t: string, npc?: string): Step => ({ do: "journal", text: t, ...(npc ? { npc } : {}) });
const referee = (command: Record<string, unknown> & { command_type: string }): Step => ({ do: "referee", command });
const grantItem = (item_id: string, quantity = 1, who = "@first"): Step => referee({ command_type: "grant_item", source: null, character_id: who, item_id, quantity, spell_ids: [] });
const grantGold = (gp: number): Step => referee({ command_type: "grant_coins", source: null, character_id: "@first", coins: coins({ gp }), coins_dice: null });
const notSet = (f: string): Condition => ({ flag: f, set: true, not: true });
const isSet = (f: string): Condition => ({ flag: f, set: true });
/** Steps that depend on how far the quest has come: the first case whose conditions hold, or the last steps. */
const byProgress = (cases: [Condition[], Step[]][], otherwise: Step[]): Step[] => cases.reduceRight<Step[]>((rest, [when, then]) => [{ do: "if", when, then, else: rest }], otherwise);
const narrative = (n: Partial<Record<"refusal" | "success" | "fired" | "offer" | "progress" | "completion" | "journal" | "guidance" | "speaker", string>>) => ({
  refusal: "",
  success: "",
  fired: "",
  offer: "",
  progress: "",
  completion: "",
  journal: "",
  guidance: "",
  speaker: "",
  ...n,
});

interface Effect {
  damage?: string;
  save?: "death" | "wands" | "paralysis" | "breath" | "spells";
  half?: boolean;
  fall?: number;
}
function trap(kind: "room" | "treasure", trigger: "enter" | "open" | "leave", e: Effect, o: { party?: boolean; chance?: number } = {}): TrapSpec {
  return {
    kind,
    trigger,
    affects: o.party ? "party" : "triggerer",
    chance_in_six: o.chance ?? 2,
    resets: false,
    effect: {
      damage_dice: e.damage ?? null,
      volley_dice: null,
      save: e.save ? { category: e.save, modifier: 0, on_save: e.half ? "half" : "negates" } : null,
      kills: false,
      poison: false,
      condition: null,
      condition_duration_dice: null,
      condition_duration_amount: null,
      condition_duration_unit: null,
      fall_feet: e.fall ?? null,
      transition: null,
      manual: null,
    },
  };
}

/** A wandering-monster table for one dungeon: a d6, one row per entry. */
function wandering(id: string, label: string, rows: [name: string, monster: string, dice: string][]): LevelSpec["wandering"] {
  const table: WanderingTable = {
    id,
    label,
    min_level: 1,
    max_level: 1,
    dice: "1d6",
    rows: rows.map(([name, monster, dice], i) => ({
      roll: i + 1,
      roll_max: null,
      name,
      entry: { kind: "monster", monster_ids: [monster], variant_dice: null },
      count_dice: dice,
      count_fixed: null,
      requires: null,
    })) as WanderingTable["rows"],
    overrides_applied: [],
  };
  return { chance_in_six: 1, interval_turns: 2, table, enabled: true };
}

const STEP: Record<Dir, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const OPPOSITE: Record<Dir, Dir> = { north: "south", south: "north", east: "west", west: "east" };

/**
 * A room's set piece: the room's own squares, drawn by hand as `inside` (two squares per cell each way),
 * inside a border of rock with a way out wherever the map's links lead out of the room, and on `exit`'s
 * side of the entrance cell for the way back to town.
 */
function piece(map: string[], letter: string, links: Link[], notes: string, inside: string[], exit?: { at: [number, number]; side: Dir }): SetPiece {
  const cells: [number, number][] = [];
  map.forEach((row, y) => [...row].forEach((c, x) => c === letter && cells.push([x, y])));
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0 + 1, Math.max(...ys) - y0 + 1];
  if (cells.length !== w * h) throw new Error(`Room "${letter}" isn't a rectangle.`);
  if (inside.length !== 2 * h || inside.some((r) => r.length !== 2 * w)) throw new Error(`Room "${letter}"'s set piece must be ${2 * w} squares wide and ${2 * h} deep.`);
  const W = 2 * w + 2;
  const H = 2 * h + 2;
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? "#" : inside[y - 1]![x - 1]!)));
  const at = (x: number, y: number) => map[y]?.[x] ?? ".";
  const out = (cx: number, cy: number, side: Dir) => {
    const sx = 1 + 2 * (cx - x0);
    const sy = 1 + 2 * (cy - y0);
    if (side === "north") g[0]![sx] = g[0]![sx + 1] = ">";
    if (side === "south") g[H - 1]![sx] = g[H - 1]![sx + 1] = ">";
    if (side === "west") g[sy]![0] = g[sy + 1]![0] = ">";
    if (side === "east") g[sy]![W - 1] = g[sy + 1]![W - 1] = ">";
  };
  for (const [x, y, dir] of links) {
    const [dx, dy] = STEP[dir];
    if (at(x, y) === letter && at(x + dx, y + dy) !== letter) out(x, y, dir);
    if (at(x + dx, y + dy) === letter && at(x, y) !== letter) out(x + dx, y + dy, OPPOSITE[dir]);
  }
  if (exit) out(exit.at[0], exit.at[1], exit.side);
  return { notes, rows: g.map((r) => r.join("")) };
}

/** One dungeon of the six: its map, rooms and links, and each room's set piece inside. */
interface Site {
  id: string;
  map: string[];
  rooms: Record<string, Room>;
  links: Link[];
  pieces: Record<string, [notes: string, inside: string[]]>;
  entrance: [number, number];
  exit: Dir;
}

// ---- The module ---------------------------------------------------------------------------------

export function buildWardstones(t: Templates): { doc: AdventureDocument; bx: Sidecar } {
  const doc = blankAdventure(WARDSTONES_NAME);
  const p = payloadOf(doc);
  p.description =
    "For two hundred years six wardstones in the standing stones on Brackenford green have kept the Ashen King asleep under Mount Cinder. On the dark of the moon a cult called the Ashen Hand stole all six, and gave each one to a keeper of its own to hide. Find them, one after another, and bring them home.";
  p.hooks = [
    "Warden Elspeth, who keeps the Wardring, will pay for every stone brought home.",
    "Ash falls with the rain in Brackenford now, and the hearths won't burn hot. The old folk say the Ashen King is stirring.",
    "Each stone, set back in its socket, is said to know where its brothers are.",
  ];
  p.party = { min_level: 1, max_level: 6, min_size: 4, max_size: 6 };
  p.town.name = "Brackenford";
  p.town.description =
    "A river town of mills and tanneries where the Bracken bends under the hills. On the green stands the Wardring, six grey standing stones around a burnt patch of grass, and in the side of every stone is an empty socket the size of a fist.";
  p.town.referee_notes =
    "Warden Elspeth Fenwright keeps the Wardring and gives the quest. Bram Tolliver keeps the Bent Oar inn, Captain Halvard the watch, and Nell Ashby, the smith's daughter, follows the party about. As the wardstones come home the town's talk changes, and some of its people give gifts.";
  p.town.services = ["equipment", "temple healing", "treasure buyers"];

  // Items of the module's own: the six wardstones, the cult's letters, and keys.
  const item = (id: string, name: string, plural: string) => {
    const it = customCopy("items", doc, t.gear, name) as Record<string, unknown>;
    it.id = id;
    it.display_name = name.toLowerCase();
    it.display_name_plural = plural;
    it.cost_gp = 0;
    it.lot_size = 1;
    it.capacity_coins = null;
    it.params = {};
    return id;
  };
  const STONE_NAMES = ["First Wardstone", "Second Wardstone", "Third Wardstone", "Fourth Wardstone", "Fifth Wardstone", "Sixth Wardstone"];
  const stones = STONE_NAMES.map((n, i) => item(`wardstone-${i + 1}`, `The ${n}`, `${n.toLowerCase()}s`));
  const letters = [
    item("malk-letter", "Malk's Letter", "letters"),
    item("nettle-charm", "Nettle's Bone Charm", "bone charms"),
    item("vey-journal", "Sister Vey's Journal", "journals"),
    item("ulvar-map", "Ulvar's Map", "maps"),
    item("varn-orders", "Varn's Orders", "orders"),
  ];
  const skritKey = item("skrit-key", "Rat-Bone Key", "rat-bone keys");
  const thornKey = item("thorn-key", "Thorn Key", "thorn keys");
  const barrowKey = item("barrow-key", "Barrow Key", "barrow keys");
  const varnKey = item("treasury-key", "Treasury Key", "treasury keys");
  const emberKey = item("ember-key", "Ember Key", "ember keys");

  // The named foes, copied from the engine's monsters, some of them grown (B/X: THAC0 is 20 less the hit dice, from 2 HD up).
  const foe = (template: string, name: string, plural: string, xp: number, intro: string, hd?: [count: number, average: number]) => {
    const m = customCopy("monsters", doc, t[template]!, name) as Record<string, unknown>;
    m.display_name = name;
    m.display_name_plural = plural;
    m.xp = xp;
    m.intro = intro;
    if (hd) {
      const thac0 = Math.max(2, 20 - hd[0]);
      m.hit_dice = { ...(m.hit_dice as object), count: hd[0], modifier: 0, average_hp: hd[1] };
      m.thac0 = thac0;
      m.attack_bonus = 19 - thac0;
    }
    return m.id as string;
  };
  const skrit = foe("kobold", "Skrit the Rat-King", "Skrit the Rat-Kings", 50, "A kobold in a cloak of stitched rat-skins, a crown of rat skulls on his head and a rusty sabre in his fist.", [3, 14]);
  const malk = foe("acolyte", "Brother Malk", "Brother Malks", 35, "The town's old bell-ringer, in a grey robe smeared with ash, a soot-black hand painted across his face.", [2, 10]);
  const hrask = foe("gnoll", "Hrask One-Ear", "Hrask One-Ears", 175, "A huge gnoll with one ear bitten off, a war-flail in his paws and a necklace of human teeth.", [5, 24]);
  const nettle = foe("medium", "Old Nettle", "Old Nettles", 300, "A bent old woman in a cloak of dead leaves, eyes like wet stones, a staff of twisted blackthorn in her hand.", [5, 20]);
  const vey = foe(
    "medium",
    "Sister Vey",
    "Sister Veys",
    500,
    "A pale woman in the grey of the Ashen Hand, a necklace of finger bones about her throat and a candle of human fat in her hand.",
    [6, 26],
  );
  const aldermere = foe(
    "wight",
    "King Aldermere",
    "King Aldermeres",
    500,
    "A tall wight in a rusted crown and rotted royal robes, a bronze sword in his hand and cold blue light where his eyes were.",
    [6, 27],
  );
  const graak = foe("troll", "Graak the Rime-Troll", "Graak the Rime-Trolls", 1000, "A troll gone blue-white with frost, icicles in his matted hair, his claws long as daggers.", [6, 30]);
  const rimefang = foe("white_dragon", "Rimefang", "Rimefangs", 1600, "A white dragon, her scales like old ice, frost smoking from her jaws.", [7, 28]);
  const ulvar = foe(
    "acolyte",
    "Frost-Priest Ulvar",
    "Frost-Priest Ulvars",
    650,
    "A tall man in white furs and the grey of the Ashen Hand, his beard frozen stiff, a mace of black iron in his hand.",
    [5, 22],
  );
  const varn = foe(
    "veteran_3",
    "Sir Varn, the Ashen Knight",
    "Ashen Knights",
    2300,
    "A knight in black plate scorched grey, a burnt hand blazoned on his shield and a great sword glowing dull red.",
    [10, 50],
  );
  const ogreGuard = foe("ogre", "Varnholt ogre-guard", "Varnholt ogre-guards", 275, "An ogre in a mail coat and the burnt-hand tabard of Varnholt, a great club over its shoulder.", [6, 30]);
  const ashguard = foe("veteran_3", "Ashen Hand zealot", "Ashen Hand zealots", 300, "A cultist in grey mail and an ash-white mask, a black hand on its breast and a flame-blackened sword.", [6, 27]);
  const morwen = foe(
    "medium",
    "Morwen the Ash-Seer",
    "Morwen the Ash-Seers",
    3500,
    "A tall woman wrapped in smoke, her skin cracked like a cooling lava flow, red light leaking from the cracks, and a staff of black glass in her hand.",
    [9, 40],
  );

  const bx = emptySidecar(p.name);
  bx.levels = {};
  bx.set_pieces = {};
  bx.ruleset = { combat_mode: "tactical", tactical_side_turns: "combatants" };
  bx.art = { monsters: {}, items: {}, areas: {} };
  const triggers: TriggerSpec[] = [];
  const quests: QuestSpec[] = [];
  const events: BxEvent[] = [];

  /** Lay out one dungeon: its single level, its rooms and links, and every room's set piece. */
  const site = (d: DungeonSpec, l: LevelSpec, s: Site) => {
    draw(l, s.map, s.rooms, s.links, bx.levels![`${d.id}:1`]!);
    l.entrance = s.entrance;
    for (const [letter, r] of Object.entries(s.rooms)) {
      const pc = s.pieces[letter];
      if (!pc) throw new Error(`Room "${letter}" (${r.name}) in ${d.name} has no set piece.`);
      const entry = s.map[s.entrance[1]]![s.entrance[0]] === letter ? { at: s.entrance, side: s.exit } : undefined;
      try {
        bx.set_pieces![`${d.id}:1:${r.id}`] = piece(s.map, letter, s.links, pc[0], pc[1], entry);
      } catch (e) {
        throw new Error(`${d.name}: ${(e as Error).message}`);
      }
    }
    for (const letter of Object.keys(s.pieces)) if (!s.rooms[letter]) throw new Error(`${d.name} has a set piece for "${letter}", which isn't a room.`);
  };
  /** A new dungeon of one level. */
  const dungeon = (i: number, name: string, description: string, wallset: NonNullable<Sidecar["levels"]>[string]["wallset"]) => {
    const d = i === 0 ? p.dungeons[0]! : addDungeon(doc, name);
    d.id = WARD_DUNGEONS[i]!;
    d.name = name;
    d.description = description;
    d.levels[0]!.name = LEVEL_NAMES[i]!;
    bx.levels![`${d.id}:1`] = { wallset };
    return { d, l: d.levels[0]! };
  };
  const area = (dungeon: string, id: string) => ({ dungeon, level: 1, area: id });

  /**
   * The engine's side of a chapter: the stone's journal entry when it's found, the flag that brings it
   * home (set when the party walks into town carrying it), the letter's entry, and the chapter's quest.
   */
  const chapter = (n: number, o: { name: string; offer: string; done: string; find: [string, string]; boss: [string, string]; stoneNote: string; letter?: [string, string]; xp: number }) => {
    const stone = stones[n - 1]!;
    const D = WARD_DUNGEONS[n - 1]!;
    triggers.push(
      {
        id: `stone-${n}-found`,
        name: STONE_NAMES[n - 1]!,
        when: { pattern_type: "item_acquired", item_id: stone },
        conditions: [],
        repeatable: false,
        chance_in_six: null,
        consequences: [{ command_type: "set_flag", source: null, key: `ward${n}.found`, value: true }],
        narrative: narrative({ journal: o.stoneNote }),
      },
      {
        id: `stone-${n}-home`,
        name: `The ${STONE_NAMES[n - 1]} comes home`,
        when: { pattern_type: "town_entered" },
        conditions: [{ condition_type: "has_item", item_id: stone, consumes: false, negate: false }],
        repeatable: false,
        chance_in_six: null,
        consequences: [{ command_type: "set_flag", source: null, key: `ward${n}.set`, value: true }],
        narrative: narrative({}),
      },
    );
    if (o.letter)
      triggers.push({
        id: `letter-${n}`,
        name: o.letter[0],
        when: { pattern_type: "item_acquired", item_id: letters[n - 1]! },
        conditions: [],
        repeatable: false,
        chance_in_six: null,
        consequences: [{ command_type: "set_flag", source: null, key: `letter${n}.read`, value: true }],
        narrative: narrative({ journal: o.letter[1] }),
      });
    quests.push({
      id: `chapter-${n}`,
      name: o.name,
      activation: { pattern: { pattern_type: "flag_set", key: `ch${n}.open`, value: true }, conditions: [] },
      objectives: [
        {
          id: "find",
          name: o.find[0],
          when: { pattern: { pattern_type: "area_entered", dungeon_id: D, level_number: 1, area_id: o.find[1] }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "keeper",
          name: o.boss[0],
          when: { pattern: { pattern_type: "monster_defeated", template_id: o.boss[1], outcome: null }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "stone",
          name: `Take back the ${STONE_NAMES[n - 1]!.toLowerCase()}`,
          when: { pattern: { pattern_type: "item_acquired", item_id: stone }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "home",
          name: "Set it in its socket in the Wardring",
          when: { pattern: { pattern_type: "flag_set", key: `ward${n}.set`, value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: o.xp }],
      completion: "all",
      concludes_adventure: false,
      narrative: narrative({ offer: o.offer, completion: o.done, speaker: "Warden Elspeth" }),
    });
  };

  // ==== Chapter 1: The Undercroft ===================================================================
  {
    const { d, l } = dungeon(0, "The Undercroft", "The old brick drains and cellars under Brackenford's tannery quarter, where the river runs underground.", "sewer");
    l.description = "Brick tunnels, black water, and the smell of the tanneries above.";
    l.referee_notes =
      "Brother Malk, the town's bell-ringer and the Ashen Hand's man in Brackenford, carried the first wardstone down here and paid Skrit's kobolds to keep it. Skrit, who calls himself the Rat-King, keeps it on his throne with the key to his hoard. Malk keeps the cult's shrine past the warren. Rats own the cistern, centipedes the mushroom cellar, and two giant toads the flooded crossing. The smugglers who used these drains a generation ago left a cache behind a secret door off the warren.";
    const map = [
      "..........................",
      ".JJ...IIII.......HHH......",
      ".JJ###IIII#######HHH......",
      "......IIII.......HHH......",
      "...................#......",
      ".GG................#......",
      ".GG#######FFFF######......",
      "..........FFFF............",
      ".........#FFFF............",
      ".........#................",
      "..EEEE...#.....DDD........",
      "..EEEE###CCC...DDD........",
      ".........CCC...DDD........",
      ".........CCC....#.........",
      "..........#.....#.........",
      "..........BBBB###.........",
      "..........BBBB............",
      "..........BBBB............",
      "...........#..............",
      "...........AA.............",
      "...........AA.............",
      "..........................",
    ];
    const links: Link[] = [
      [11, 18, "south", "open"],
      [11, 17, "south", "open"],
      [13, 15, "east", "door", { look: "planks" }],
      [16, 12, "south", "open"],
      [10, 15, "north", "open"],
      [10, 13, "south", "door", { look: "banded" }],
      [5, 11, "east", "open"],
      [9, 11, "west", "open"],
      [9, 11, "north", "door", { look: "planks" }],
      [9, 8, "east", "open"],
      [2, 6, "east", "open"],
      [9, 6, "east", "secret"],
      [13, 6, "east", "door", { look: "studded" }],
      [19, 3, "south", "door", { look: "arched" }],
      [17, 2, "west", "door", { look: "double" }],
      [9, 2, "east", "open"],
      [6, 2, "west", "open"],
      [2, 2, "east", "locked", { key: skritKey, look: "iron" }],
    ];
    const rooms: Record<string, Room> = {
      A: {
        id: "outfall",
        name: "The outfall",
        description:
          "A brick arch under the tannery wharf, where the town's drains spill into the river. Inside, the tunnel climbs out of the water onto a ledge, and someone has nailed a rat's tail to the wall as a warning.",
        notes: "The way in from the river bank.",
      },
      B: {
        id: "cistern",
        name: "The rat cistern",
        description: "A round brick cistern, half full of black water, its ledges heaped with gnawed rubbish. The water boils with rats as big as cats, and their eyes shine in your light.",
        notes: "Giant rats. A drowned drain-man's purse lies under the water by the north wall.",
        encounter: enc([["giant_rat", 8]], { lair: true, seen: true }),
        features: [cache("drowned-purse", "A drowned drain-man's purse, caught on a grate under the water.", { cell: [10, 15], coins: { gp: 150 }, hidden: true, guarded: false })],
      },
      C: {
        id: "toll-gate",
        name: "Kobold toll-gate",
        description:
          "A guardroom where three tunnels meet, shut off with a gate of planks and old bed-frames. Behind it, kobolds with spears yap at you and bang a pot. Somebody has chalked a crown on the gate, with a rat in it.",
        notes: "Skrit's gate-guard. They take a toll from anyone who comes through.",
        encounter: enc([["kobold", 6]], { aware: true, seen: true }),
        features: [cache("toll-pot", "The toll pot, a dented copper kettle full of coins.", { coins: { sp: 500, gp: 50 } })],
      },
      D: {
        id: "mushroom-cellar",
        name: "Mushroom cellar",
        description:
          "An old tannery cellar where pale mushrooms grow taller than a man. One of them begins to shriek as your light falls on it, and long-legged centipedes come pouring out of the dark between the stalks.",
        notes: "Giant centipedes; a shrieker among the mushrooms screams, but does no harm. The bones of a lost adventurer lie under the biggest mushroom, with his pack.",
        encounter: enc([["centipede_giant", 5]], { lair: true, seen: true }),
        features: [cache("lost-pack", "The bones of an adventurer, and his mouldy pack.", { coins: { gp: 220 }, valuables: [gem("Moss agate", 100)], magic: ["potion_of_healing"] })],
      },
      E: {
        id: "crossing",
        name: "The flooded crossing",
        description: "The tunnel drops into a wide pool, waist-deep, where three drains run together. Stepping stones cross it, and two huge, warty toads squat on them, throats pulsing.",
        notes: "Giant toads. A smugglers' strongbox lies sunk in the silt at the west end.",
        encounter: enc([["toad_giant", 2]], { lair: true, seen: true }),
        features: [cache("sunk-box", "A small iron box, sunk in the silt.", { cell: [2, 10], coins: { gp: 380 }, valuables: [jewel("Silver locket", 300)], hidden: true, guarded: false })],
      },
      F: {
        id: "warren",
        name: "Kobold warren",
        description:
          "A long cellar crammed with kobold nests: heaps of rags, straw and stolen washing, stinking of wet dog. Kobolds boil up out of them with knives and slings, shrieking for their king.",
        notes: "The kobolds' nest and their hoard of stolen odds and ends. The secret door to the smugglers' cache is in the west wall, behind a hanging tannery hide.",
        encounter: enc([["kobold", 8]], { lair: true, seen: true }),
        features: [cache("kobold-hoard", "The kobolds' hoard: a heap of stolen spoons, buttons and coins.", { coins: { sp: 1500, gp: 450 }, valuables: gems(3, "Bloodstone", 100) })],
      },
      G: {
        id: "smugglers-cache",
        name: "Smugglers' cache",
        description: "A dry brick room behind the warren, forgotten for thirty years: stacked casks, a table with a ledger rotted to pulp, and a heavy chest under it.",
        notes: "The Bracken smugglers' last cache, behind a secret door in the warren's west wall.",
        features: [
          cache("smuggler-chest", "A heavy chest of smuggled coin and a velvet roll of jewellery.", { coins: { gp: 2000 }, valuables: [jewel("Gold torc", 600), jewel("Pearl earrings", 400)] }),
        ],
      },
      H: {
        id: "malk-shrine",
        name: "The ash shrine",
        description:
          "An old well-house deep under the town, made into a shrine: a black hand painted on the wall over an altar of bricks, heaped with ash. Brother Malk, the town's bell-ringer, turns from it with a knife in his hand, and two skeletons step out of the alcoves on either side.",
        notes: "Malk raised the skeletons from the town's old plague pit. His letter from the cult is on the altar, with the town's offerings he stole.",
        encounter: enc(
          [
            [malk, 1, [10]],
            ["skeleton", 3],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [cache("ash-altar", "The ash altar, with a letter and a silver censer on it.", { coins: { gp: 500 }, valuables: [jewel("Silver censer", 700, 20)], items: [letters[0]!] })],
      },
      I: {
        id: "rat-throne",
        name: "The Rat-King's hall",
        description:
          "A brick hall where four drains meet, lit by stolen candles, and alive with his pet rats. On a throne of broken chairs sits a kobold in a cloak of rat-skins with a crown of rat skulls, and in his lap, like a toy, a smooth grey stone the size of a fist that glows faintly blue.",
        notes: "Skrit and his bodyguard. The first wardstone and the key to his hoard are on the throne.",
        encounter: enc(
          [
            [skrit, 1, [14]],
            ["kobold", 5],
            ["giant_rat", 4],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [cache("rat-throne-seat", "The throne of broken chairs, and what's under the cushion.", { coins: { gp: 1500 }, valuables: gems(2, "Amethyst", 500), items: [stones[0]!, skritKey] })],
      },
      J: {
        id: "rat-hoard",
        name: "The Rat-King's hoard",
        description: "A locked strongroom, the tannery guild's old vault, where Skrit keeps everything his kobolds ever stole: chests, silver plate, and a sword in a good scabbard.",
        notes: "Locked; the rat-bone key is on Skrit's throne.",
        features: [
          cache("guild-vault", "The tannery guild's chests, and Skrit's pile of plunder.", {
            coins: { gp: 2400, pp: 200 },
            valuables: [jewel("Guild master's chain", 900, 10)],
            magic: ["sword_plus_1"],
          }),
        ],
      },
    };
    const pieces: Site["pieces"] = {
      A: ["The wet ledge inside the outfall arch, a rat's tail nailed over it.", [",..%", "....", "@...", "..M,"]],
      B: ["The cistern's ring of ledges round black water; the rats swarm out of the middle.", ["@.....;.", "..~~~~..", ".~~~~~~.", ".~~M~~~.", "..~~~~..", "%.;....%"]],
      C: ["The plank gate across the guardroom; the kobolds behind it bang their pot.", ["......", "XX.XX.", "..M...", "......", "...@..", "......"]],
      D: ["Giant mushrooms in rows, the shrieker among them; the dead adventurer under the biggest.", ["F....F", "..M...", "......", "...%..", ".F....", "...@.."]],
      E: ["Stepping stones across the waist-deep pool; the toads squat in the middle.", ["~,~~,~~@", "~~M~~,~.", "~,~~,~~.", ",~~~,~~~"]],
      F: ["Kobold nests of rags and straw down the cellar; their hoard heaped by the east wall.", [";=;..;=X", "=;.M.;;X", "@.....;=", ";=;.=;;;", "=;..;;=;", ";;=..=;;"]],
      G: ["Stacked casks and the smugglers' table.", ["OO.X", "O...", "..T@", "M.T."]],
      H: ["The brick altar heaped with ash under the black hand; alcoves either side where the skeletons stood.", ["..AA..", "B.M..B", "......", "%....%", "......", "..@..."]],
      I: ["Skrit's throne of broken chairs on the north wall, candles all round, and the four drains' mouths.", ["B..XX..B", "...M....", "%.,...,.", "...,...@", ".,....,.", "B......B"]],
      J: ["The guild's chests and Skrit's plunder.", ["XX.X", "....", "M...", "..@."]],
    };
    site(d, l, { id: d.id, map, rooms, links, pieces, entrance: [11, 20], exit: "south" });
    l.wandering = wandering("undercroft", "Undercroft wanderers", [
      ["Rats from the cistern", "giant_rat", "1d6"],
      ["Rats from the cistern", "giant_rat", "1d6"],
      ["A kobold patrol", "kobold", "1d4+1"],
      ["A kobold patrol", "kobold", "1d4+1"],
      ["Centipedes", "centipede_giant", "1d3"],
      ["Malk's skeletons", "skeleton", "1d2"],
    ]);
    bx.levels![`${d.id}:1`]!.fixtures = { "11,19:west": "grate", "18,1:north": "sconce", "7,1:north": "chains" };
    chapter(1, {
      name: "The First Wardstone",
      offer: "Warden Elspeth says the first stone went down into the Undercroft, under the tannery quarter.",
      done: "The first stone sits in its socket, and the ash stops falling on Brackenford.",
      find: ["Find the thieves' den in the Undercroft", "toll-gate"],
      boss: ["Defeat Skrit the Rat-King", skrit],
      stoneNote: "The first wardstone: smooth and grey, warm, with a blue light deep inside it.",
      letter: [
        "Malk's letter",
        "A letter on Brother Malk's altar, sealed with a black hand: 'Malk. The first stone stays under the town with the Rat-King; let the town look for it in the sky. The second goes to Old Nettle in the Thornwood. Ring the bell twice when it is done. — M.'",
      ],
      xp: 150,
    });
    events.push(
      {
        id: "u-arrive",
        name: "The Undercroft",
        trigger: { on: "area", ...area(d.id, "outfall") },
        steps: [
          text("The outfall stinks of tannery and river. Somewhere inside, a lot of small things are squeaking, and further off, a pot is being banged like a gong.", "The Undercroft", {
            scene: "dungeon_gate",
          }),
        ],
      },
      {
        id: "u-gate",
        name: "The toll-gate",
        trigger: { on: "area", ...area(d.id, "toll-gate") },
        steps: [text("'Toll! Toll for the Rat-King!' the kobolds shriek. 'Pay or be eaten!' None of them waits to see whether you'll pay.")],
      },
      {
        id: "u-shrine",
        name: "Brother Malk",
        trigger: { on: "area", ...area(d.id, "malk-shrine") },
        steps: [
          text(
            "'You,' says Brother Malk, who rang the bells at every wedding in Brackenford for thirty years. 'You don't understand. When He wakes, the faithful will be spared. Only the faithful.'",
            "Brother Malk",
            { monster: malk },
          ),
        ],
      },
      {
        id: "u-throne",
        name: "The Rat-King",
        trigger: { on: "area", ...area(d.id, "rat-throne") },
        steps: [text("'Mine!' shrieks Skrit, clutching the glowing stone to his chest. 'Shiny is the Rat-King's! Kill them, my brave ones!'", "Skrit the Rat-King", { monster: skrit })],
      },
    );
    bx.art!.monsters![skrit] = "kobold";
    bx.art!.monsters![malk] = "acolyte";
    bx.art!.areas![`${d.id}:1:rat-throne`] = `monster:${skrit}`;
    bx.art!.areas![`${d.id}:1:malk-shrine`] = "scene:dark_altar";
    bx.art!.areas![`${d.id}:1:rat-hoard`] = "scene:treasure_hoard";
  }

  // ==== Chapter 2: The Thornwood ====================================================================
  {
    const { d, l } = dungeon(1, "The Thornwood", "An old wood of oak and blackthorn in the hills west of Brackenford, where the charcoal burners work.", "forest");
    l.description = "Clearings joined by deer-trails under oaks older than the town.";
    l.referee_notes =
      "Old Nettle, a hedge-witch sworn to the Ashen Hand, keeps the second wardstone in her hut in the heart of the wood, behind a hedge of blackthorn that opens only to the thorn key. The gnolls of Hrask One-Ear camp in the wood as her guards and keep the key; they have taken the charcoal burner Wynn and his family to burn charcoal for them. The gnolls' hanged victims, raised by Nettle, hang in wait in the hanging tree, wolves den in the north-west, spiders spin in the brambles, and two black bears keep a hollow near the trailhead. Nettle's buried crock of gold is in the garden behind her hut, through a gap in the hedge only a careful eye will find.";
    const map = [
      "............................",
      ".IIII....GGGG.......FFFFF...",
      ".IIII####GGGG#######FFFFF...",
      ".IIII....GGGG.......FFFFF...",
      "......................#.....",
      "..JJJ.................#.....",
      "..JJJ######DDDDD#######.....",
      "..JJJ......DDDDD............",
      "...........DDDDD######EEE...",
      ".............#........EEE...",
      ".............#..............",
      ".....CCC.....#..............",
      ".....CCC#####BBBB...........",
      ".....CCC.....BBBB...........",
      "..............#.............",
      "..............#.............",
      "..HHH#########AAA...........",
      "..HHH.........AAA...........",
      "..............AAA...........",
      "............................",
    ];
    const links: Link[] = [
      [14, 16, "north", "open"],
      [14, 13, "south", "open"],
      [4, 16, "east", "open"],
      [13, 16, "east", "open"],
      [13, 12, "north", "open"],
      [13, 8, "south", "open"],
      [7, 12, "east", "open"],
      [12, 12, "east", "open"],
      [15, 8, "east", "open"],
      [22, 8, "west", "open"],
      [4, 6, "east", "door", { look: "braced" }],
      [11, 6, "west", "open"],
      [15, 6, "east", "open"],
      [22, 3, "south", "open"],
      [20, 2, "west", "open"],
      [12, 2, "east", "locked", { key: thornKey, look: "planks" }],
      [9, 2, "west", "open"],
      [4, 2, "east", "secret"],
    ];
    const rooms: Record<string, Room> = {
      A: {
        id: "trailhead",
        name: "The trailhead",
        description:
          "Where the woodcutters' road gives out, a deer-trail runs on into the Thornwood under oaks as broad as cottages. A woodcutter's axe is buried in a stump, and beside it a crude totem of feathers and a dog's skull has been hung up as a warning.",
        notes: "The way in and out. The totem is a gnoll warning sign.",
      },
      B: {
        id: "hanging-tree",
        name: "The hanging tree",
        description:
          "A dead oak in a clearing of nettles, its branches hung with old gibbet chains and the men the gnolls hanged in them. As you come into the clearing, the hanged men lift their heads, and the chains let them drop.",
        notes: "Zombies: the gnolls' victims, raised by Nettle to keep the trail. A hanged poacher's purse is still in the chains.",
        encounter: enc([["zombie", 3]], { lair: true, seen: true }),
        features: [cache("gibbet-purse", "A purse on a skeleton in the gibbet chains.", { coins: { gp: 200 } })],
      },
      C: {
        id: "wolf-den",
        name: "Wolf den",
        description: "A hollow under a fallen oak, deep in leaves and gnawed bones. The wolves come out of it low and fast, four of them, ribs showing.",
        notes: "Gnoll-starved wolves. A dead huntsman lies half-buried in the leaves at the back of the den.",
        encounter: enc([["normal_wolf", 4]], { lair: true, seen: true }),
        features: [
          cache("huntsman", "A huntsman's body under the leaves, his purse and a silver horn on him.", {
            cell: [5, 11],
            coins: { gp: 300 },
            valuables: [jewel("Silver hunting horn", 200, 20)],
            hidden: true,
            guarded: false,
          }),
        ],
      },
      D: {
        id: "gnoll-camp",
        name: "Gnoll camp",
        description:
          "A big clearing trampled to mud round a fire pit, with hide shelters around its edge and a spit turning over the fire. Gnolls lounge around it gnawing bones, and as they see you they come up yipping and reaching for their spears.",
        notes: "Hrask's war-band. Their shared loot is in a sack by the fire.",
        encounter: enc([["gnoll", 6]], { lair: true, seen: true }),
        features: [cache("loot-sack", "A sack of loot by the fire pit.", { coins: { sp: 2000, gp: 600 }, valuables: gems(4, "Banded agate", 100) })],
      },
      E: {
        id: "brambles",
        name: "The bramble thicket",
        description: "Brambles close in overhead into a green tunnel, strung with webs as thick as rope. A traveller hangs in one, wrapped like a fly. Things scuttle in the thorns on every side.",
        notes: "Crab spiders. The cocooned traveller has his money belt and a lady's brooch.",
        encounter: enc([["crab_spider", 4]], { lair: true, seen: true }),
        features: [cache("cocoon", "The cocooned traveller, and his money belt.", { coins: { gp: 400 }, valuables: [jewel("Enamelled brooch", 400)] })],
      },
      F: {
        id: "hrask-oak",
        name: "Hrask's oak",
        description:
          "A great hollow oak at the head of the trail, hung with skulls and stolen shields. A huge one-eared gnoll lounges in a chair of antlers at its foot, his guards around him, and a key carved from blackthorn hangs on a thong round his neck.",
        notes: "Hrask One-Ear and his guard. The thorn key opens the hedge to Nettle's hut. His treasure is in the hollow of the oak.",
        encounter: enc(
          [
            [hrask, 1, [24]],
            ["gnoll", 4],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [
          cache("oak-hollow", "The hollow of the oak, stuffed with Hrask's share.", {
            coins: { gp: 1500 },
            valuables: [jewel("Gold armband", 1000), gem("Sardonyx", 250), gem("Sardonyx", 250)],
            items: [thornKey],
          }),
        ],
      },
      G: {
        id: "nettle-hut",
        name: "Old Nettle's hut",
        description:
          "Inside the blackthorn hedge, a crooked hut with a turf roof, beehives all round it humming like a forge. Bunches of herbs and small dead things hang from the eaves. An old woman in a cloak of dead leaves waits in the doorway, and in her hands the second wardstone glows blue.",
        notes: "Old Nettle and her bees. She has the second wardstone and the bone charm the cult gave her; her savings are in a pot on the hearth.",
        encounter: enc(
          [
            [nettle, 1, [20]],
            ["killer_bee", 6],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [
          cache("nettle-hearth", "A pot on the hearth, and a silver mirror on the wall.", {
            coins: { gp: 800 },
            valuables: [jewel("Silver hand-mirror", 1200, 10)],
            items: [stones[1]!, letters[1]!],
            magic: ["potion_of_healing"],
          }),
        ],
      },
      H: {
        id: "bear-hollow",
        name: "Bear hollow",
        description: "A dell of ferns where a stream runs under the roots of a beech. Two black bears are tearing open a bees' nest in the bank, and they turn, growling, honey on their muzzles.",
        notes: "Black bears. An old pilgrim's bones lie in the ferns with a garnet ring.",
        encounter: enc([["black_bear", 2]], { lair: true, seen: true }),
        features: [cache("pilgrim-bones", "A pilgrim's bones among the ferns, with a ring still on the finger.", { valuables: [jewel("Garnet ring", 300)] })],
      },
      I: {
        id: "witch-garden",
        name: "The witch's garden",
        description:
          "Behind Nettle's hut, through a gap in the hedge, a garden of poisonous things: foxglove, nightshade, toadstools as tall as children. In the middle, under a flat stone, something is buried.",
        notes: "Through a secret gap in the hedge. Nettle's buried crock of gold, a lifetime of a witch's fees.",
        features: [cache("buried-crock", "A crock buried under the flat stone.", { coins: { gp: 2500 }, valuables: gems(3, "Peridot", 500) })],
      },
      J: {
        id: "burners-pen",
        name: "Charcoal burners' pen",
        description:
          "A clearing of charcoal clamps, smoking under their turf, and a pen of stakes where a man, a woman and two children sit in chains, black with soot. Two gnolls with whips stand over them.",
        notes: "Wynn the charcoal burner and his family, made to burn charcoal for the gnolls.",
        encounter: enc([["gnoll", 2]], { seen: true, aware: true }),
        features: [cache("burners-box", "Wynn's tin box of savings, kicked into a corner.", { coins: { gp: 200 } })],
      },
    };
    const pieces: Site["pieces"] = {
      A: ["The end of the woodcutters' road: great oak trunks and the gnolls' totem.", ["P....P", "..,...", ".M..;.", "...,..", "P..@.P", "..;..."]],
      B: ["The dead oak in the middle of the clearing, its gibbet chains on the ground below.", ["..;..;..", ".P.PP.M.", "..~PP~..", "@..;...."]],
      C: ["Leaves and bones under the fallen oak.", [";%;.%.", "%;M;..", ";;...@", ";%;...", "%;;.;.", ";.%;;%"]],
      D: ["The gnolls' fire pit and spit in the middle, hide shelters round the edge, their loot by the fire.", ["=;.=..;=..", "..T..H....", ";..M..H.=.", "@........;", "..=.XX..=.", ";=..XX...."]],
      E: ["The web-hung tunnel through the brambles.", ["*,*,,*", ",*M*.,", "@..,*.", "*,,*,*"]],
      F: ["The great hollow oak on the north side, braziers of the gnolls' fires beside it.", ["..PPPP...B", "..PPPP....", "%...M....%", "..........", "B..;...@..", "...;.....,"]],
      G: ["Nettle's crooked hut, her hearth and table, and the hives along the hedge.", ["TT..H..O", "......OO", "..M.....", "*......*", "...@....", "O.,..,.."]],
      H: ["Ferns and leaf mould in the dell, the beech roots on the north side.", ["%;;.P.", ";M;...", ";;...@", "P..,.."]],
      I: ["Toadstools as tall as children, in rows.", ["F.F..F.F", "........", ".F.M..F.", "........", "F..@..F.", "..F...F."]],
      J: ["The smoking clamps and the prisoners' pen of stakes.", ["~.;;.~", "....M.", "XX....", "......", ".@..XX", "~....."]],
    };
    site(d, l, { id: d.id, map, rooms, links, pieces, entrance: [15, 18], exit: "south" });
    l.wandering = wandering("thornwood", "Thornwood wanderers", [
      ["A gnoll hunting party", "gnoll", "1d4"],
      ["A gnoll hunting party", "gnoll", "1d4"],
      ["Hanged men from the tree", "zombie", "1d3"],
      ["Wolves", "normal_wolf", "1d3"],
      ["Spiders in the trees", "crab_spider", "1d2"],
      ["Nettle's bees", "killer_bee", "1d6"],
    ]);
    chapter(2, {
      name: "The Second Wardstone",
      offer: "The first stone's light pointed west, into the Thornwood, where Malk's letter said a hedge-witch called Old Nettle has the second.",
      done: "The second stone sits beside the first, and the river runs clear again.",
      find: ["Find the gnolls' camp in the Thornwood", "gnoll-camp"],
      boss: ["Defeat Old Nettle", nettle],
      stoneNote: "The second wardstone, smelling of herbs and smoke, its blue light a little greener than the first's.",
      letter: [
        "Nettle's bone charm",
        "A charm of knuckle-bones on a cord, with a strip of bark tied to it in Nettle's spidery hand: 'The third goes to Sister Vey at the barrow. She will wake the old king to keep it. Burn this.'",
      ],
      xp: 150,
    });
    quests.push({
      id: "side-2-wynn",
      name: "The Charcoal Burners",
      activation: { pattern: { pattern_type: "flag_set", key: "wynn.met", value: true }, conditions: [] },
      objectives: [
        {
          id: "free",
          name: "Free Wynn and his family",
          when: { pattern: { pattern_type: "flag_set", key: "wynn.freed", value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "home",
          name: "See them safe to Brackenford",
          when: { pattern: { pattern_type: "flag_set", key: "wynn.home", value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 100 }],
      completion: "all",
      concludes_adventure: false,
      narrative: narrative({ offer: "Wynn the charcoal burner and his family were slaves of the gnolls in the Thornwood.", completion: "Wynn's children run all the way across the green." }),
    });
    events.push(
      {
        id: "t-arrive",
        name: "The Thornwood",
        trigger: { on: "area", ...area(d.id, "trailhead") },
        steps: [
          text(
            "The road gives out, and the oaks close overhead. It's very quiet: no birdsong at all. Far off in the wood, something laughs, high and yipping, and another thing answers it.",
            "The Thornwood",
            { scene: "campfire" },
          ),
        ],
      },
      {
        id: "t-wynn",
        name: "Wynn in the pen",
        trigger: { on: "area", ...area(d.id, "burners-pen") },
        conditions: [notSet("wynn.freed")],
        repeatable: true,
        steps: [
          flag("wynn.met"),
          say("wynn", "Bless you, whoever you are. Wynn, charcoal burner, and this is my Meg and the little ones. The gnolls made us burn for them; the witch wants charcoal for something."),
          {
            do: "ask",
            npc: "wynn",
            text: "Will you strike these chains off?",
            choices: [
              {
                label: "Free them.",
                steps: [
                  flag("wynn.freed"),
                  journal("We freed Wynn the charcoal burner and his family in the Thornwood. They'll make their own way to Brackenford.", "wynn"),
                  say("wynn", "The witch's hedge opens to a key of blackthorn; One-Ear wears it on his neck. And mind her bees. We'll go by the river path. Gods keep you."),
                ],
              },
              { label: "Not yet.", steps: [say("wynn", "Don't leave us long, friends.")] },
            ],
          },
        ],
      },
      {
        id: "t-hrask",
        name: "Hrask",
        trigger: { on: "area", ...area(d.id, "hrask-oak") },
        steps: [text("Hrask One-Ear rises from his antler chair and shakes his flail. 'Witch said little men would come. Witch said eat them.'", "Hrask One-Ear", { monster: hrask })],
      },
      {
        id: "t-nettle",
        name: "Old Nettle",
        trigger: { on: "area", ...area(d.id, "nettle-hut") },
        steps: [text("'Come for my pretty stone?' Old Nettle croons, and the hives begin to roar. 'My little ones will have your eyes first.'", "Old Nettle", { monster: nettle })],
      },
      {
        id: "t-garden",
        name: "The witch's garden",
        trigger: { on: "area", ...area(d.id, "witch-garden") },
        steps: [text("The air in the garden is thick and sweet, and nothing here is safe to eat. In the middle, a flat stone has been lifted and put back many times.")],
      },
      {
        id: "wynn-home",
        name: "Wynn comes home",
        trigger: { on: "town" },
        conditions: [isSet("wynn.freed"), notSet("wynn.home")],
        steps: [
          text("Wynn and his family are waiting on the green, scrubbed clean and in borrowed clothes, and the children run to meet you.", "Home"),
          say("wynn", "I've nothing to give you but this, friends: a sack of the best charcoal in the vale. And my thanks, all my life."),
          flag("wynn.home"),
        ],
      },
    );
    bx.npcs = { ...bx.npcs, wynn: { name: "Wynn the charcoal burner", portrait: { preset: "farmer", hair: "#2a2a2a" } } };
    bx.art!.monsters![hrask] = "gnoll";
    bx.art!.monsters![nettle] = "medium";
    bx.art!.areas![`${d.id}:1:hrask-oak`] = `monster:${hrask}`;
    bx.art!.areas![`${d.id}:1:gnoll-camp`] = "monster:gnoll";
  }

  // ==== Chapter 3: The Barrow of Aldermere ===========================================================
  {
    const { d, l } = dungeon(2, "The Barrow of Aldermere", "The great barrow of the old kings of the vale, on the downs north of Brackenford.", "crypt");
    l.description = "Stone passages under a long grassy mound, cold and dry, smelling of old bones.";
    l.referee_notes =
      "Sister Vey, the Ashen Hand's necromancer, carried the third wardstone into the barrow and woke its dead to keep it: the honour guard's skeletons, the embalmers' zombies, and King Aldermere himself, a wight, in his tomb behind a door that opens to the barrow key Vey carries. Ghouls have come up into the ossuary pit, the king's walled-in mourners keep their gallery, and the old king's knights lie in their rest as wights. The kings' treasury is behind a secret door in the corner of the hall of shields.";
    const map = [
      "..........................",
      ".JJ....IIIII.....HHH..FFF.",
      ".JJ####IIIII#####HHH##FFF.",
      ".......IIIII.....HHH..FFF.",
      "..................#.......",
      "..................#.......",
      "..........GGGG#####.......",
      "..........GGGG............",
      "..........GGGG............",
      "...........#..............",
      "..EEE......#.....DDD......",
      "..EEE######CCC...DDD......",
      "...........CCC...DDD......",
      "...........CCC....#.......",
      "............#.....#.......",
      "..........BBBBB####.......",
      "..........BBBBB...........",
      "..........BBBBB...........",
      "............#.............",
      "...........AAA............",
      "...........AAA............",
      "..........................",
    ];
    const links: Link[] = [
      [12, 18, "south", "open"],
      [12, 17, "south", "door", { look: "double" }],
      [12, 15, "north", "open"],
      [12, 13, "south", "door", { look: "banded" }],
      [14, 15, "east", "open"],
      [18, 12, "south", "open"],
      [4, 11, "east", "open"],
      [10, 11, "east", "door", { look: "planks" }],
      [11, 11, "north", "open"],
      [11, 8, "south", "door", { look: "arched" }],
      [13, 6, "east", "open"],
      [18, 3, "south", "door", { look: "arched" }],
      [19, 2, "east", "open"],
      [21, 2, "east", "door", { look: "studded" }],
      [16, 2, "east", "open"],
      [11, 2, "east", "locked", { key: barrowKey, look: "double" }],
      [7, 2, "west", "open"],
      [2, 2, "east", "secret"],
    ];
    const rooms: Record<string, Room> = {
      A: {
        id: "barrow-door",
        name: "The barrow door",
        description:
          "Two standing stones and a lintel mark the barrow's mouth at the end of its long mound. The stone that sealed it has been rolled aside, fresh scrapes in the turf, and cold air breathes out of the dark.",
        notes: "The way in and out.",
      },
      B: {
        id: "hall-of-shields",
        name: "Hall of shields",
        description:
          "A long hall lined with the painted shields of the old kings' honour guard. Below each shield a skeleton stands in a niche, and as your light falls on them, all of them turn their heads.",
        notes: "Skeletons of the honour guard, woken by Vey. Four of the shields are bossed with silver.",
        encounter: enc([["skeleton", 8]], { aware: true, seen: true }),
        features: [cache("silver-shields", "Four shields bossed with silver.", { valuables: Array.from({ length: 4 }, () => jewel("Silver-bossed shield", 300, 50)) })],
      },
      C: {
        id: "embalmers",
        name: "The embalmers' room",
        description: "Stone tables, jars of resin, hooks and knives. The embalmers who served the kings lie on their own tables, wrapped in stained linen, and they are sitting up.",
        notes: "Zombies. The embalmers' gold leaf and their best jars are on the shelves.",
        encounter: enc([["zombie", 5]], { lair: true, seen: true }),
        features: [cache("gold-leaf", "Books of gold leaf and alabaster jars on a shelf.", { coins: { gp: 800 }, valuables: [jewel("Alabaster canopic jar", 500, 30)] })],
      },
      D: {
        id: "ghoul-pit",
        name: "The ghoul pit",
        description: "The floor has fallen into a pit of tumbled bones, and the bones are moving. Grey, hairless things with long tongues climb up out of it, hissing.",
        notes: "Ghouls, come up from below. Under the bones at the bottom of the pit, the purse of a grave-robber they caught.",
        encounter: enc([["ghoul", 3]], { lair: true, seen: true }),
        features: [cache("pit-purse", "A grave-robber's bag, deep in the bones.", { cell: [17, 10], coins: { gp: 1500 }, hidden: true, guarded: false })],
      },
      E: {
        id: "ossuary",
        name: "The ossuary",
        description: "A room walled with skulls set in mortar, thousands of them, their eye sockets set with polished stones. Something long and many-legged is feeding among the bones on the floor.",
        notes: "Carcass crawlers. The skulls' eyes are semi-precious stones.",
        encounter: enc([["carcass_crawler", 2]], { lair: true, seen: true }),
        features: [cache("skull-eyes", "Polished stones in the skulls' eyes.", { valuables: gems(4, "Polished onyx", 250) })],
      },
      F: {
        id: "mourners",
        name: "The mourners' gallery",
        description: "A gallery of weeping stone women, their faces covered. Behind them, veiled and grey, the barrow's hired mourners stand where they were walled in with their king, and they turn.",
        notes: "Skeletons and ghouls: the mourners walled in with the king. Offerings of coin and a silver wreath lie at the statues' feet.",
        encounter: enc(
          [
            ["skeleton", 4],
            ["ghoul", 2],
          ],
          { lair: true, seen: true },
        ),
        features: [cache("offerings", "Coins and a silver wreath at the statues' feet.", { coins: { gp: 1000 }, valuables: [jewel("Silver funeral wreath", 800, 20)] })],
      },
      G: {
        id: "vey-chapel",
        name: "Vey's chapel",
        description:
          "The barrow's chapel, made over to the Ashen Hand: candles of grey fat everywhere, the black hand smeared over the old altar, and a woman in grey kneeling before it with a book open. Her dead rise from the floor around her.",
        notes: "Sister Vey and her zombies. Her journal, the barrow key, and the chapel's silver.",
        encounter: enc(
          [
            [vey, 1, [26]],
            ["zombie", 4],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [
          cache("vey-lectern", "Vey's lectern, the old altar's silver, and a key of yellowed bone.", {
            coins: { gp: 1500 },
            valuables: [jewel("Silver candelabrum", 1000, 30)],
            items: [barrowKey, letters[2]!],
            magic: ["potion_of_healing", "scroll_of_protection_from_undead"],
          }),
        ],
      },
      H: {
        id: "knights-rest",
        name: "The knights' rest",
        description: "Six stone biers in two rows, each with a knight carved on its lid. Two of the lids have been pushed aside, and two cold, grey-faced knights stand waiting, swords drawn.",
        notes: "Wights: two of Aldermere's knights; silver or magic is needed to hurt them. Their grave goods are on the biers, and the sword of the first knight is magic.",
        encounter: enc([["wight", 2]], { lair: true, seen: true }),
        features: [
          cache("grave-goods", "Grave goods on the knights' biers.", { valuables: Array.from({ length: 3 }, () => jewel("Knight's gold collar", 600, 10)), magic: ["sword_plus_1_plus_3_vs_undead"] }),
        ],
      },
      I: {
        id: "aldermere-tomb",
        name: "King Aldermere's tomb",
        description:
          "A domed tomb, its walls painted with hunts and battles, a great stone sarcophagus in the middle under a canopy of rotten gold cloth. The lid lies smashed on the floor. On the sarcophagus's edge sits a tall figure in a crown, with a glowing blue stone set into the pommel of his sword.",
        notes: "King Aldermere, a wight, and the skeletons of his guard; silver or magic is needed to hurt him. Vey set the third wardstone in his sword's pommel; it comes out when he falls.",
        encounter: enc(
          [
            [aldermere, 1, [27]],
            ["skeleton", 4],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [cache("sarcophagus", "The sarcophagus and the king's grave goods.", { coins: { gp: 3000, pp: 400 }, valuables: [jewel("Crown of the vale kings", 2500, 20)], items: [stones[2]!] })],
      },
      J: {
        id: "kings-treasury",
        name: "The kings' treasury",
        description: "A tiny chamber behind a hidden door, untouched since the barrow was sealed: chests of old coin and two great jewels on a velvet cushion.",
        notes: "Behind a secret door at the end of the passage west of the tomb.",
        features: [cache("treasury-chests", "Chests of old coin, and two jewels on a cushion.", { coins: { gp: 3000 }, valuables: gems(2, "Star sapphire", 1000) })],
      },
    };
    const pieces: Site["pieces"] = {
      A: ["The standing stones of the barrow's mouth.", ["S....S", "..%...", ".M....", "..@..."]],
      B: ["Shields on the walls, skeletons' niches, and two rows of pillars down the hall.", ["S.S.S.S.S.", "..........", "P...M...P.", "..........", "P...@...P.", "%........%"]],
      C: ["The embalmers' stone tables.", ["TT..TT", "......", "..M...", "T....T", "......", "..@..."]],
      D: ["Bones tumbled across the floor into the pit.", ["%%,%%.", "%.M..%", ",%...,", "%..%..", ".,...@", "%%...."]],
      E: ["Bones heaped against the skull walls.", ["%%%%%%", "%.M..%", "%....@", "%%,%%%"]],
      F: ["The veiled stone mourners along both walls.", ["S.S.S.", "......", "..M...", "......", "...@..", "S.S.S."]],
      G: ["The old altar under the black hand, braziers of grey candles, and the chapel benches.", ["B.AA..B.", "...M....", "%.....%.", "........", "...@....", "TT....TT"]],
      H: ["The knights' biers in two rows.", ["AA..AA", "......", "..M...", "......", "AA.@AA", "......"]],
      I: ["The great sarcophagus under its canopy, braziers in the corners, statues of the king either side.", ["B...AA...B", "....AA....", "S...M....S", "..........", "P...@....P", ".........."]],
      J: ["The treasury's chests.", ["XX.X", "....", "M..@", ".OO."]],
    };
    site(d, l, { id: d.id, map, rooms, links, pieces, entrance: [12, 20], exit: "south" });
    l.wandering = wandering("barrow", "Barrow wanderers", [
      ["Skeletons of the guard", "skeleton", "1d4"],
      ["Skeletons of the guard", "skeleton", "1d4"],
      ["Zombies", "zombie", "1d3"],
      ["Ghouls from the pit", "ghoul", "1d3"],
      ["Mourners from the gallery", "skeleton", "1d4"],
      ["A wight", "wight", "1d2"],
    ]);
    bx.levels![`${d.id}:1`]!.fixtures = { "12,19:west": "plaque", "8,2:north": "sconce", "21,1:north": "sconce" };
    chapter(3, {
      name: "The Third Wardstone",
      offer: "The second stone's light pointed north, to the Barrow of Aldermere on the downs, where Nettle's charm said Sister Vey has the third.",
      done: "The third stone sits in its socket, and the town's dogs stop howling at night.",
      find: ["Enter the Barrow of Aldermere", "hall-of-shields"],
      boss: ["Lay King Aldermere to rest", aldermere],
      stoneNote: "The third wardstone, prised from the pommel of a dead king's sword. It is cold to the touch, but its light is steady.",
      letter: [
        "Sister Vey's journal",
        "Sister Vey's journal, in a tidy hand: '...the fourth stone went north into the Rimefangs with Brother Ulvar, to the white wyrm's caves. Ulvar says the wyrm will lie on it like a hen on an egg, and no one will think to look under a dragon. The Ash-Seer is pleased with us.'",
      ],
      xp: 400,
    });
    events.push(
      {
        id: "b-arrive",
        name: "The barrow",
        trigger: { on: "area", ...area(d.id, "barrow-door") },
        steps: [
          text(
            "The barrow's breath is cold and dry, and it smells of dust and old spices. Deep inside, something is scraping, slow and steady, like a sword being dragged along stone.",
            "The Barrow of Aldermere",
            { scene: "graveyard" },
          ),
        ],
      },
      {
        id: "b-plaque",
        name: "The barrow stone",
        trigger: { on: "action", label: "Read the carved stone", where: { dungeon: d.id, level: 1, wall: "12,19:west" } },
        steps: [
          text("The runes are worn, but still clear: 'ALDERMERE, KING OF THE VALE. HIS TREASURE LIES WHERE HIS GUARD STANDS WATCH; SEEK IT WEST OF THE KING, AND LET HIM SLEEP.'", "The barrow stone"),
          flag("barrow.read"),
        ],
      },
      {
        id: "b-shields",
        name: "The hall of shields",
        trigger: { on: "area", ...area(d.id, "hall-of-shields") },
        steps: [text("The skeletons step down from their niches with a dry rattle, all at once, like soldiers on parade. Each has a candle of grey fat burning in its ribs.")],
      },
      {
        id: "b-vey",
        name: "Sister Vey",
        trigger: { on: "area", ...area(d.id, "vey-chapel") },
        steps: [text("Sister Vey closes her book and smiles. 'The king does not like visitors. Neither do I. Rise, my dears.'", "Sister Vey", { monster: vey })],
      },
      {
        id: "b-king",
        name: "King Aldermere",
        trigger: { on: "area", ...area(d.id, "aldermere-tomb") },
        steps: [text("The dead king stands, and his voice is wind in a dry well. 'WHO WAKES THE KING? WHO WOULD TAKE WHAT THE KING KEEPS?'", "King Aldermere", { monster: aldermere })],
      },
      {
        id: "b-treasury",
        name: "The treasury",
        trigger: { on: "area", ...area(d.id, "kings-treasury") },
        conditions: [isSet("barrow.read")],
        steps: [text("'West of the king,' the barrow stone said. Here it is, the old kings' treasury, untouched in a thousand years.")],
      },
    );
    bx.art!.monsters![vey] = "medium";
    bx.art!.monsters![aldermere] = "wight";
    bx.art!.areas![`${d.id}:1:aldermere-tomb`] = `monster:${aldermere}`;
    bx.art!.areas![`${d.id}:1:vey-chapel`] = "scene:dark_altar";
    bx.art!.areas![`${d.id}:1:kings-treasury`] = "scene:treasure_hoard";
  }

  // ==== Chapter 4: The Rimefang Caves =================================================================
  {
    const { d, l } = dungeon(3, "The Rimefang Caves", "Ice caves high in the Rimefang mountains, north of the barrow downs, where the snow never melts.", "ice");
    l.description = "Caves of blue ice and black rock, and a cold that bites through any cloak.";
    l.referee_notes =
      "Brother Ulvar, a frost-priest of the Ashen Hand, brought the fourth wardstone to the caves of the white dragon Rimefang, made a bargain with her, and gave it to her to lie on. He camps in the caves with a few hired swords. White apes nest at the frozen falls, wolves and a pair of polar bears den in side caves, frost spiders spin in a crevasse off the ice bridge, and Graak the rime-troll guards the way to the dragon and eats whatever she leaves. A dwarf prospector, Durga Stonebrow, the last of a lost expedition, is trapped alive in the ruins of its camp. A crystal grotto behind Graak's larder hides living statues and a fortune in crystal.";
    const map = [
      "............................",
      ".KKKKK....IIII.......HHH....",
      ".KKKKK####IIII#######HHH....",
      ".KKKKK....IIII.......HHH....",
      "............#...............",
      "............#.......FFF.....",
      "...........JJJJ#####FFF.....",
      "...........JJJJ.............",
      "...........JJJJ.............",
      ".............#..............",
      "..DDD........#..............",
      "..DDD#####EEEEE.............",
      "..........EEEEE.............",
      "............#.......CCC.....",
      "............#.......CCC.....",
      ".........BBBBBB#####CCC.....",
      ".........BBBBBB.............",
      ".........BBBBBB.............",
      "...........#................",
      "..GGG######AAA..............",
      "..GGG......AAA..............",
      "............................",
    ];
    const links: Link[] = [
      [11, 18, "south", "open"],
      [11, 17, "south", "open"],
      [4, 19, "east", "open"],
      [10, 19, "east", "open"],
      [12, 15, "north", "open"],
      [12, 12, "south", "open"],
      [14, 15, "east", "open"],
      [19, 15, "east", "open"],
      [13, 11, "north", "open"],
      [13, 8, "south", "door", { look: "braced" }],
      [4, 11, "east", "open"],
      [9, 11, "east", "open"],
      [14, 6, "east", "open"],
      [19, 6, "east", "open"],
      [12, 6, "north", "open"],
      [12, 3, "south", "door", { look: "iron" }],
      [13, 2, "east", "open"],
      [21, 2, "west", "open"],
      [10, 2, "west", "door", { look: "banded" }],
      [5, 2, "east", "open"],
    ];
    const rooms: Record<string, Room> = {
      A: {
        id: "ice-mouth",
        name: "The ice cave mouth",
        description: "A black crack in a cliff of blue ice, a cave mouth hung with icicles like teeth. The wind moans in it. Big clawed footprints, and smaller booted ones, go in and come out again.",
        notes: "The way in and out.",
      },
      B: {
        id: "frozen-falls",
        name: "The frozen falls",
        description:
          "A great cavern where a waterfall has frozen solid, a wall of green ice forty feet high. Shaggy white apes nest in the hollows behind it, and they come swinging down the ice, beating their chests and screaming.",
        notes: "White apes. Their nest is full of bright things they've carried in.",
        encounter: enc([["ape_white", 4]], { lair: true, seen: true }),
        features: [cache("ape-nest", "The apes' nest of bright stones.", { valuables: gems(5, "Rock crystal", 200) })],
      },
      C: {
        id: "lost-camp",
        name: "The lost expedition",
        description:
          "A dwarven camp, its tents torn and buried in drifted snow, frozen dwarves lying where they fell. One of them moves: a grey-bearded dwarf pinned under a fallen pit-prop, alive, blue with cold.",
        notes: "Durga Stonebrow, the last of a dwarven prospecting party, trapped for days. Her party's strongbox is in the wreck of the main tent.",
        features: [
          cache("dwarf-strongbox", "The expedition's strongbox, in the wreck of the main tent.", {
            coins: { gp: 3000 },
            valuables: [jewel("Dwarven gold chain", 1000, 5)],
            magic: ["potion_of_healing", "potion_of_fire_resistance"],
          }),
        ],
      },
      D: {
        id: "spider-crevasse",
        name: "The spider crevasse",
        description: "A crevasse in the ice, roofed with webs gone stiff with frost. Frozen bodies hang in it, and black widows as big as dogs pick their way down to you.",
        notes: "Giant black widows. The frozen bodies were adventurers; their gear is still on them.",
        encounter: enc([["black_widow", 3]], { lair: true, seen: true }),
        features: [cache("frozen-dead", "The frozen dead in the webs, and what they carried.", { coins: { gp: 2000 }, valuables: [jewel("Silver-chased dagger hilt", 1500, 10)] })],
      },
      E: {
        id: "ice-bridge",
        name: "The ice bridge",
        description: "A bridge of ice over a chasm whose bottom you can't see. It creaks as you step onto it, and a cold wind howls up from below.",
        notes: "A careless step on the bridge cracks it. Frozen into the ice at the far end, a dead man's purse of gems.",
        trap: trap("room", "enter", { damage: "2d6", save: "paralysis", half: true }, { chance: 2 }),
        features: [cache("frozen-purse", "A purse frozen into the ice.", { cell: [14, 11], valuables: gems(2, "Aquamarine", 1000), hidden: true })],
      },
      F: {
        id: "bear-den",
        name: "Bear den",
        description: "A side cave walled with old snow, stinking of fish. Two great white bears rise up on their hind legs as you come in.",
        notes: "Polar bears. The bones of a hunter lie at the back, with a ring on one finger.",
        encounter: enc([["polar_bear", 2]], { lair: true, seen: true }),
        features: [cache("hunter-bones", "A hunter's bones at the back of the den.", { coins: { gp: 500 }, magic: ["ring_of_protection"] })],
      },
      G: {
        id: "wolf-cave",
        name: "The wolf cave",
        description: "A low cave off the entrance, warm with the breath of the wolves sleeping in it: huge grey wolves, bigger than ponies, that wake as one.",
        notes: "Dire wolves. Nothing of value, but they hunt the cave mouth.",
        encounter: enc([["dire_wolf", 4]], { lair: true, seen: true }),
      },
      H: {
        id: "crystal-grotto",
        name: "The crystal grotto",
        description: "A grotto of crystals, white and violet, growing from every wall. Some of the crystal shapes are shaped like people, and as you watch, they turn their faceted heads.",
        notes: "Crystal living statues. The grotto's best crystals are worth a fortune to a jeweller.",
        encounter: enc([["crystal_living_statue", 4]], { lair: true, seen: true }),
        features: [cache("grotto-crystals", "The grotto's best crystals.", { valuables: gems(6, "Violet crystal", 500) })],
      },
      I: {
        id: "graak-larder",
        name: "Graak's larder",
        description:
          "A cave of frozen meat: elk, goats, and things that were people, hung on hooks of ice. A troll gone blue-white with frost straightens up from the carcass he was gnawing, and a white ape cowers behind him.",
        notes: "Graak the rime-troll, who keeps the way to Rimefang's lair and eats her leavings, and an ape that serves him. His hoard is under the meat.",
        encounter: enc(
          [
            [graak, 1, [30]],
            ["ape_white", 1],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [cache("larder-hoard", "Graak's hoard under the frozen meat.", { coins: { gp: 4000 }, valuables: [jewel("Ivory and gold drinking horn", 2000, 20)] })],
      },
      J: {
        id: "ulvar-camp",
        name: "Ulvar's camp",
        description:
          "A camp in a dry cave, round a fire of dragon-bought coal: bedrolls, a table with maps on it, crates of supplies. A tall man in white furs and the grey of the Ashen Hand stands up from the fire, his hired swords around him.",
        notes: "Frost-Priest Ulvar and three mercenaries. His map and the cult's payment for the dragon are on the table.",
        encounter: enc(
          [
            [ulvar, 1, [22]],
            ["veteran_3", 3],
          ],
          { lair: true, seen: true, aware: true },
        ),
        features: [
          cache("ulvar-table", "Ulvar's table and strongbox.", { coins: { gp: 3000, pp: 600 }, valuables: [jewel("Jade dragon figurine", 1500, 10)], items: [letters[3]!], magic: ["shield_plus_1"] }),
        ],
      },
      K: {
        id: "rimefang-lair",
        name: "Rimefang's lair",
        description:
          "A vast cave of blue ice, so cold your breath falls as snow. A white dragon lies coiled on a heap of coin and frost-white bones, and under her breast, where she warms it like an egg, something glows blue.",
        notes: "Rimefang, a white dragon, and her hoard. The fourth wardstone is under her.",
        encounter: enc([[rimefang, 1, [28]]], { lair: true, seen: true, aware: true }),
        features: [
          cache("dragon-hoard", "Rimefang's hoard.", { coins: { gp: 8000, pp: 1000 }, valuables: [...gems(4, "Diamond", 1000), jewel("Frost-silver circlet", 3000, 5)], items: [stones[3]!] }),
        ],
      },
    };
    const pieces: Site["pieces"] = {
      A: ["Icicles over the cave mouth, snow drifted in.", [",....,", "..M...", "....,.", "..@..."]],
      B: ["The frozen waterfall's wall of ice at the north-west, broken ice on the floor.", ["PPPP...,....", "..........,.", "...M........", "............", ",.....@.....", "..,........."]],
      C: ["The wreck of the dwarves' camp: crates, a table, a barrel of supplies.", ["XX..T.", "......", "%.M..%", "......", "..@..X", "O....."]],
      D: ["Frost-stiff webs across the crevasse.", ["**,.**", "*.M.,*", "....*@", "*,**.*"]],
      E: ["The narrow bridge of ice over the chasm; rock edges drop away either side.", ["##........", "#...M....#", "@.........", "........##"]],
      F: ["Fish bones and old snow in the den.", ["%%.%..", ".M..,.", "%....@", "..%..."]],
      G: ["The wolves' warm, low cave.", ["%..%..", ".M....", "....,@", "%.,..."]],
      H: ["Crystal spires growing from the floor.", ["S..S..", "...M..", ".S..S.", "......", "S..@.S", "......"]],
      I: ["Meat on hooks of ice, chains hanging, bones underfoot.", ["~%~..%~.", "%...%...", "..M.....", "....%..%", "...@....", "%~....~%"]],
      J: ["Ulvar's fire, bedrolls round it, crates of supplies.", ["=.=.H.=.", "........", "X..M...X", "........", "...@..==", "XX......"]],
      K: ["The dragon's hoard heaped in the middle of the ice cave, bones all round it.", ["%,.....,.%", "..........", "....M.....", ",........,", "....@.....", "%.,....,.%"]],
    };
    site(d, l, { id: d.id, map, rooms, links, pieces, entrance: [12, 20], exit: "south" });
    l.wandering = wandering("rimefang", "Rimefang wanderers", [
      ["White apes", "ape_white", "1d3"],
      ["White apes", "ape_white", "1d3"],
      ["Dire wolves", "dire_wolf", "1d3"],
      ["Ulvar's sell-swords", "veteran_3", "1d4"],
      ["A frost spider", "black_widow", "1d2"],
      ["A polar bear", "polar_bear", "1d2"],
    ]);
    chapter(4, {
      name: "The Fourth Wardstone",
      offer: "The third stone's light pointed to the Rimefang mountains, where Vey's journal says the fourth lies under a white dragon.",
      done: "The fourth stone burns in the Wardring, and the snow on the Rimefangs turns pink at sunset again.",
      find: ["Find the frost-priest's camp in the caves", "ulvar-camp"],
      boss: ["Slay Rimefang", rimefang],
      stoneNote: "The fourth wardstone, warm from the dragon's breast, frost still smoking off it.",
      letter: [
        "Ulvar's map",
        "Ulvar's map of the vale, with Castle Varnholt ringed in charcoal and a note beside it: 'Fifth to Sir Varn. He holds the castle for us now; his ogres will keep it. When all is ready, he marches on Brackenford.'",
      ],
      xp: 800,
    });
    quests.push({
      id: "side-4-durga",
      name: "The Last Prospector",
      activation: { pattern: { pattern_type: "flag_set", key: "durga.met", value: true }, conditions: [] },
      objectives: [
        {
          id: "free",
          name: "Free Durga Stonebrow",
          when: { pattern: { pattern_type: "flag_set", key: "durga.freed", value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "home",
          name: "Bring her to Brackenford",
          when: { pattern: { pattern_type: "flag_set", key: "durga.home", value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 200 }],
      completion: "all",
      concludes_adventure: false,
      narrative: narrative({
        offer: "Durga Stonebrow, a dwarf prospector, was trapped in her expedition's wrecked camp in the Rimefang caves.",
        completion: "Durga drinks the Bent Oar dry in your honour.",
      }),
    });
    events.push(
      {
        id: "r-arrive",
        name: "The Rimefang caves",
        trigger: { on: "area", ...area(d.id, "ice-mouth") },
        steps: [
          text(
            "The cold inside the cave is worse than the wind outside: it comes up out of the deep places like breath. The ice walls glow blue with daylight from far above, and somewhere deep in the mountain, something huge is snoring.",
            "The Rimefang Caves",
            { scene: "underground_lake" },
          ),
        ],
      },
      {
        id: "r-durga",
        name: "Durga",
        trigger: { on: "area", ...area(d.id, "lost-camp") },
        conditions: [notSet("durga.freed")],
        repeatable: true,
        steps: [
          flag("durga.met"),
          say("durga", "Don't just stand there gawping! Get this beam off me. Durga Stonebrow. The rest of my lads are... well. You can see."),
          {
            do: "ask",
            npc: "durga",
            text: "Lift the pit-prop off her?",
            choices: [
              {
                label: "Lift it together.",
                steps: [
                  flag("durga.freed"),
                  journal("We freed Durga Stonebrow, the last of a dwarven expedition, from her wrecked camp in the Rimefang caves.", "durga"),
                  say(
                    "durga",
                    "A troll came first, then the priest in white with his sell-swords. The dragon's past the troll, through an iron door. Watch the bridge; it's rotten ice. I'll find my own way down to your town. Leave the strongbox; no, take it. They won't need it now.",
                  ),
                ],
              },
              { label: "Not yet.", steps: [say("durga", "Then hurry. I can't feel my legs.")] },
            ],
          },
        ],
      },
      {
        id: "r-ulvar",
        name: "Ulvar",
        trigger: { on: "area", ...area(d.id, "ulvar-camp") },
        steps: [
          text("'Brackenford's heroes,' Ulvar says, and his beard crackles as he smiles. 'The Ash-Seer told us you'd come. She told us to make sure you stay.'", "Frost-Priest Ulvar", {
            monster: ulvar,
          }),
        ],
      },
      {
        id: "r-graak",
        name: "Graak",
        trigger: { on: "area", ...area(d.id, "graak-larder") },
        steps: [text("The troll sniffs, and grins with too many teeth. 'Warm meat,' he says. 'Graak is so tired of cold meat.'", "Graak the Rime-Troll", { monster: graak })],
      },
      {
        id: "r-dragon",
        name: "Rimefang",
        trigger: { on: "area", ...area(d.id, "rimefang-lair") },
        steps: [
          text("Rimefang lifts her head and the cave goes colder still. 'Little thieves. The priest promised me no one would come. I will remember to eat him too.'", "Rimefang", {
            monster: rimefang,
          }),
        ],
      },
      {
        id: "durga-home",
        name: "Durga comes home",
        trigger: { on: "town" },
        conditions: [isSet("durga.freed"), notSet("durga.home")],
        steps: [
          text("Durga Stonebrow is sitting outside the Bent Oar with her boots off and her feet in a bucket of hot water, and she raises a tankard as you come up the street.", "Home"),
          say("durga", "There they are! Bram, another round, and put it on my tab. These ones carried me out of the ice, near enough."),
          flag("durga.home"),
        ],
      },
    );
    bx.npcs = { ...bx.npcs, durga: { name: "Durga Stonebrow", portrait: { preset: "dwarf_smith", hair: "#a0a0a0" } } };
    bx.art!.monsters![graak] = "troll";
    bx.art!.monsters![rimefang] = "white_dragon";
    bx.art!.monsters![ulvar] = "acolyte";
    bx.art!.areas![`${d.id}:1:rimefang-lair`] = `monster:${rimefang}`;
    bx.art!.areas![`${d.id}:1:graak-larder`] = `monster:${graak}`;
  }

  // ==== Chapter 5: Castle Varnholt =====================================================================
  {
    const { d, l } = dungeon(4, "Castle Varnholt", "A castle on a crag over the east road, held by Sir Varn since its lord died last winter.", "castle");
    l.description = "A grim keep of grey stone, its banners burnt and replaced with a black hand.";
    l.referee_notes =
      "Sir Varn, a knight sworn to the Ashen Hand, holds Castle Varnholt with a garrison of ogres and bugbears and means to march on Brackenford when the Ash-Seer is ready. He keeps the fifth wardstone in his solar and the treasury key on his belt. Ogres hold the bailey, hellhounds the kennels, bugbears feast in the great hall. The castle chapel is haunted by wraiths, a medusa Varn bought keeps the statue garden, iron statues guard the armoury, and gargoyles roost on the battlements between the hall and the solar. Sir Kell, the old lord's last loyal knight, rots in the cells with a pair of wererat jailers.";
    const map = [
      "............................",
      ".JJJ....IIIII.......FFFF....",
      ".JJJ####IIIII.......FFFF....",
      "........IIIII.......FFFF....",
      "..........#.........#.......",
      "..........#.........#.......",
      "..........HHHHHHHHHHH.......",
      "..........HHHHHHHHHHH.......",
      "...............#............",
      "..EEE..........#......GGG...",
      "..EEE#####DDDDDDD#####GGG...",
      "..EEE.....DDDDDDD.....GGG...",
      "..........DDDDDDD...........",
      "............#...............",
      "..KKK.......#.......CCC.....",
      "..KKK###BBBBBBB#####CCC.....",
      "........BBBBBBB.............",
      "........BBBBBBB.............",
      "...........#................",
      "..........AAA...............",
      "..........AAA...............",
      "............................",
    ];
    const links: Link[] = [
      [11, 18, "south", "open"],
      [11, 17, "south", "door", { look: "double" }],
      [12, 15, "north", "open"],
      [12, 12, "south", "door", { look: "double" }],
      [4, 15, "east", "locked", { key: varnKey, look: "iron" }],
      [7, 15, "east", "open"],
      [14, 15, "east", "open"],
      [19, 15, "east", "door", { look: "braced" }],
      [15, 10, "north", "open"],
      [15, 7, "south", "door", { look: "arched" }],
      [4, 10, "east", "door", { look: "arched" }],
      [9, 10, "east", "open"],
      [16, 10, "east", "door", { look: "studded" }],
      [21, 10, "east", "open"],
      [10, 6, "north", "open"],
      [10, 3, "south", "door", { look: "studded" }],
      [20, 6, "north", "door", { look: "planks" }],
      [20, 3, "south", "open"],
      [3, 2, "east", "locked", { key: varnKey, look: "iron" }],
      [8, 2, "west", "open"],
    ];
    const rooms: Record<string, Room> = {
      A: {
        id: "gatehouse",
        name: "The gatehouse",
        description:
          "The castle gate stands open, its portcullis rusted up, and the old lord's arms over it have been chiselled off and painted over with a black hand. Murder holes gape in the vault overhead.",
        notes: "The way in and out.",
      },
      B: {
        id: "bailey",
        name: "The bailey",
        description:
          "The castle yard, deep in mud and dung, stacked with stolen barrels and carts. Ogres in mail coats are rolling dice by a cart, and they heave themselves up, grinning, reaching for their clubs.",
        notes: "Ogres of the garrison. Their sack of pay is in the cart.",
        encounter: enc([["ogre", 4]], { seen: true, aware: true }),
        features: [cache("ogre-pay", "The ogres' pay sack, in the cart.", { coins: { gp: 2000, sp: 10000 } })],
      },
      C: {
        id: "kennels",
        name: "The kennels",
        description: "The castle kennels, black with soot. The hounds in them are not dogs: they are red-eyed, smoking things, and the straw smoulders where they lie.",
        notes: "Hellhounds. Varn's hounds wear collars of gold.",
        encounter: enc([["hellhound_4", 4]], { lair: true, seen: true }),
        features: [cache("hound-collars", "Four collars of gold.", { valuables: Array.from({ length: 4 }, () => jewel("Gold hound collar", 500, 10)) })],
      },
      D: {
        id: "great-hall",
        name: "The great hall",
        description:
          "The castle's great hall, its long table heaped with plates and bones and spilled wine, the old lord's tapestries slashed. Bugbears sprawl at the table, and an ogre sits at its head in the lord's chair. All of them get up.",
        notes: "Bugbears and an ogre, feasting. The lord's silver plate is still on the table.",
        encounter: enc(
          [
            ["bugbear", 6],
            ["ogre", 1],
          ],
          { seen: true, aware: true },
        ),
        features: [cache("hall-plate", "The lord's silver plate, on the table.", { coins: { gp: 3000 }, valuables: Array.from({ length: 6 }, () => jewel("Silver-gilt platter", 1000, 20)) })],
      },
      E: {
        id: "chapel",
        name: "The castle chapel",
        description: "A chapel with smashed windows, its altar overturned. It's cold, colder than outside, and pale shapes in tattered robes drift out of the walls toward you.",
        notes: "Wraiths: the old lord's chaplains, murdered by Varn. The chapel's reliquary is untouched; no one in the garrison will go in.",
        encounter: enc([["wraith", 3]], { lair: true, seen: true }),
        features: [cache("reliquary", "The chapel's reliquary, gold and crystal.", { valuables: [jewel("Gold reliquary", 5000, 30)], magic: ["mace_plus_2"] })],
      },
      F: {
        id: "statue-garden",
        name: "The statue garden",
        description:
          "A walled garden of clipped yews gone wild, and statues everywhere, of men and women in terror. A woman in a veil sits by a dry fountain, and the snakes in her hair lift their heads.",
        notes: "A medusa Varn bought to guard the way to his solar. The statues were adventurers; their purses lie at their feet. Coins in the fountain, under the dead leaves.",
        encounter: enc([["medusa", 1]], { lair: true, seen: true }),
        features: [
          cache("statue-purses", "Purses at the statues' feet.", { coins: { gp: 4000 }, valuables: gems(2, "Fire opal", 1000) }),
          cache("fountain-coins", "Coins under the leaves in the dry fountain.", { cell: [21, 2], coins: { gp: 2000 }, hidden: true, guarded: false }),
        ],
      },
      G: {
        id: "armoury",
        name: "The armoury",
        description: "Racks of weapons and armour, and in the middle of the room, three suits of iron armour on stands. As you come in, they step down from their stands.",
        notes: "Iron living statues. The garrison's payroll is in the armoury chest, and the old lord's own armour is on a stand at the back.",
        encounter: enc([["iron_living_statue", 3]], { lair: true, seen: true }),
        features: [cache("armoury-chest", "The armoury chest, and the old lord's armour.", { coins: { gp: 2000 }, magic: ["armour_plus_2"] })],
      },
      H: {
        id: "battlements",
        name: "The battlements",
        description: "The wall-walk between the great hall and the solar, open to the wind, the vale spread out below. The gargoyles on the merlons aren't stone: they unfold their wings.",
        notes: "Gargoyles, set by Varn to watch the walls.",
        encounter: enc([["gargoyle", 3]], { lair: true, seen: true }),
      },
      I: {
        id: "varn-solar",
        name: "Varn's solar",
        description:
          "The lord's solar at the top of the keep, hung with the black hand. A knight in scorched black plate stands at the window, looking toward Brackenford, and turns as you come in. The fifth wardstone glows in the hilt of his great sword. Two ogres in tabards close the door behind you.",
        notes: "Sir Varn, the Ashen Knight, with two ogre-guards. The treasury key, his orders, his sword and the fifth wardstone.",
        encounter: enc(
          [
            [varn, 1, [50]],
            [ogreGuard, 2, [30, 28]],
          ],
          { lair: true, seen: true, aware: true, stance: "attacks", fixed: true },
        ),
        features: [
          cache("varn-chest", "Varn's war chest, and what he carries.", {
            coins: { gp: 8000 },
            valuables: [jewel("Black-enamelled gold collar", 6000, 10)],
            items: [stones[4]!, varnKey, letters[4]!],
            magic: ["sword_plus_2"],
          }),
        ],
      },
      J: {
        id: "treasury",
        name: "The treasury",
        description: "The castle treasury behind an iron door: the old lord's coffers, and everything Varn has taken in a year of raiding.",
        notes: "Locked; Varn has the key.",
        features: [cache("coffers", "The treasury's coffers.", { coins: { gp: 20000, pp: 3000 }, valuables: [...gems(10, "Emerald", 1000), jewel("The old lord's coronet", 5000, 10)] })],
      },
      K: {
        id: "cells",
        name: "The cells",
        description: "Cells under the bailey, wet and stinking. A thin old knight is chained in the last one. His jailers, two greasy men with long yellow teeth, get up from their dice.",
        notes: "Wererats; only silver or magic hurts them. Sir Kell, the old lord's last knight. The cells are locked, and Varn has the key.",
        encounter: enc([["wererat", 2]], { seen: true, aware: true }),
        features: [cache("jailer-purse", "The jailers' purses.", { coins: { gp: 1000 } })],
      },
    };
    const pieces: Site["pieces"] = {
      A: ["The gate's vault, pillars either side.", ["P....P", "..M...", "......", "P.@..P"]],
      B: ["Barrels and crates in the castle yard; the ogres' cart by the north wall.", ["O.O....X.X...O", "..............", "...M.....,....", "..............", "X.....@......O", "OO..........XX"]],
      C: ["Smouldering straw and bones in the kennels.", ["%;;%;;", ";;;M;;", "@..;;%", ";;%;;;"]],
      D: [
        "The long feasting table down the middle, braziers in the corners, pillars along the walls.",
        ["B..TTTTTTTT..B", "..............", "P....M.......P", "..............", "P......@.....P", "B............B"],
      ],
      E: ["The overturned altar, braziers, statues of saints.", ["..AA..", "B.M..B", "......", "S....S", "......", "..@..."]],
      F: ["Statues of the medusa's victims among the wild yews.", ["S..S..S.", "........", ".S..M.S.", "........", "S..@..S.", "...S...."]],
      G: ["Weapon racks and armour stands.", ["XX..XX", "......", "S.M..S", "......", "TT.@TT", "......"]],
      H: ["The merlons along the wall-walk.", ["P...P...P...P...P...P.", "......................", "...M..........@.......", "P...P...P...P...P...P."]],
      I: ["Varn's table, his war chest and braziers in the solar, statues of the old lords.", ["B..TT....B", "..........", "S...M....S", "..........", "....@.....", "B..XX....B"]],
      J: ["The coffers.", ["XXOO.X", "......", "M....@", "XX..OO"]],
      K: ["Chains on the cell walls.", ["~.~.~.", ".M....", "....,@", "~.~.~."]],
    };
    site(d, l, { id: d.id, map, rooms, links, pieces, entrance: [11, 20], exit: "south" });
    l.wandering = wandering("varnholt", "Varnholt wanderers", [
      ["A bugbear patrol", "bugbear", "1d4"],
      ["A bugbear patrol", "bugbear", "1d4"],
      ["Ogres of the garrison", "ogre", "1d2"],
      ["A hellhound off its chain", "hellhound_4", "1d2"],
      ["Gargoyles", "gargoyle", "1d2"],
      ["A wraith", "wraith", "1d2"],
    ]);
    bx.levels![`${d.id}:1`]!.fixtures = { "11,19:west": "sconce", "8,1:north": "sconce", "12,1:north": "sconce", "2,14:north": "chains" };
    chapter(5, {
      name: "The Fifth Wardstone",
      offer: "The fourth stone's light pointed east, to Castle Varnholt, where Ulvar's map says Sir Varn holds the fifth.",
      done: "The fifth stone burns in the Wardring, and the east road is open again.",
      find: ["Break into Castle Varnholt", "bailey"],
      boss: ["Defeat Sir Varn, the Ashen Knight", varn],
      stoneNote: "The fifth wardstone, prised from the hilt of the Ashen Knight's sword. Its light is fierce, almost white.",
      letter: [
        "Varn's orders",
        "Orders in a sharp hand, signed with a black hand print: 'Varn. When the sixth stone is laid on the altar under Mount Cinder, the King wakes. Hold the castle until the mountain smokes, then march. I keep the last stone myself, in the Ember Deep. — Morwen.'",
      ],
      xp: 1500,
    });
    quests.push({
      id: "side-5-kell",
      name: "The Last Knight of Varnholt",
      activation: { pattern: { pattern_type: "flag_set", key: "kell.met", value: true }, conditions: [] },
      objectives: [
        { id: "free", name: "Free Sir Kell", when: { pattern: { pattern_type: "flag_set", key: "kell.freed", value: true }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
        {
          id: "home",
          name: "Bring him to Brackenford",
          when: { pattern: { pattern_type: "flag_set", key: "kell.home", value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 300 }],
      completion: "all",
      concludes_adventure: false,
      narrative: narrative({ offer: "Sir Kell, the last loyal knight of Varnholt, was a prisoner in its cells.", completion: "Sir Kell kneels on the green and swears his sword to Brackenford." }),
    });
    events.push(
      {
        id: "v-arrive",
        name: "Castle Varnholt",
        trigger: { on: "area", ...area(d.id, "gatehouse") },
        steps: [
          text(
            "The castle stands black against the sky on its crag, its banners burnt, a black hand painted on the keep. From the yard come the boom of an ogre's laugh and the clatter of dice.",
            "Castle Varnholt",
            { scene: "throne_room" },
          ),
        ],
      },
      {
        id: "v-kell",
        name: "Sir Kell",
        trigger: { on: "area", ...area(d.id, "cells") },
        conditions: [notSet("kell.freed")],
        repeatable: true,
        steps: [
          flag("kell.met"),
          say("kell", "Friends? Then you're the first I've seen in a year. Kell, knight of Varnholt, and the last of the old lord's men alive."),
          {
            do: "ask",
            npc: "kell",
            text: "His chains are fixed to the wall with an old iron staple. Prise it loose?",
            choices: [
              {
                label: "Free him.",
                steps: [
                  flag("kell.freed"),
                  journal("We freed Sir Kell, the last loyal knight of Varnholt, from the castle cells.", "kell"),
                  say(
                    "kell",
                    "Varn murdered my lord in his bed and gave his chaplains to the dark. He keeps the treasury key on his belt and a witch's stone in his sword. And beware the garden: don't look the woman in the eye. I'll go down to your town and wait for you there.",
                  ),
                ],
              },
              { label: "Not yet.", steps: [say("kell", "I have waited a year. I can wait an hour more.")] },
            ],
          },
        ],
      },
      {
        id: "v-garden",
        name: "The garden",
        trigger: { on: "area", ...area(d.id, "statue-garden") },
        steps: [text("The woman by the fountain lifts her veil. Look away, look away!", "The statue garden", { monster: "medusa" })],
      },
      {
        id: "v-varn",
        name: "Sir Varn",
        trigger: { on: "area", ...area(d.id, "varn-solar") },
        steps: [
          text("'So,' says the Ashen Knight. 'Morwen's little thorn in the foot. I was going to burn your town next month. I'll make it this week.'", "Sir Varn, the Ashen Knight", { monster: varn }),
        ],
      },
      {
        id: "kell-home",
        name: "Kell comes home",
        trigger: { on: "town" },
        conditions: [isSet("kell.freed"), notSet("kell.home")],
        steps: [
          text("Sir Kell is on the green in borrowed armour, teaching the watch to hold their spears properly. He stops when he sees you, and bows.", "Home"),
          say("kell", "Brackenford has been kind to an old man. When you go to the mountain, I wish I could ride with you. My knees say otherwise."),
          flag("kell.home"),
        ],
      },
    );
    bx.npcs = { ...bx.npcs, kell: { name: "Sir Kell", portrait: { preset: "knight", hair: "#d0d0d0" } } };
    bx.art!.monsters![varn] = "veteran";
    bx.art!.monsters![ogreGuard] = "ogre";
    bx.art!.areas![`${d.id}:1:varn-solar`] = `monster:${varn}`;
    bx.art!.areas![`${d.id}:1:treasury`] = "scene:treasure_hoard";
    bx.art!.areas![`${d.id}:1:great-hall`] = "scene:throne_room";
  }

  // ==== Chapter 6: The Ember Deep ======================================================================
  {
    const { d, l } = dungeon(5, "The Ember Deep", "The caves under Mount Cinder, where the Ashen King sleeps in the fire.", "lava");
    l.description = "Lava tubes and glowing rivers of fire under the mountain, and air that scorches the throat.";
    l.referee_notes =
      "Morwen the Ash-Seer, high priestess of the Ashen Hand, keeps the sixth wardstone in her sanctum over the Ashen King's sleeping place, and waits for the five others; with all six on her altar, he wakes. Hellhounds guard the obsidian bridge, salamanders bask in the fire pools, the cult's zealots work the forge, living statues of black rock stand in the cinder gallery, a lesser efreet bound by the cult keeps the hall of the bound, and wraiths of Fenwright's companions, who died binding the King, haunt their crypt. Fenwright's own vault, sealed two hundred years ago, is behind a secret door off the forge. The cult's hoard is behind an iron door off the sanctum, and Morwen has the ember key.";
    const map = [
      "............................",
      "..JJJ....IIIIII....GGGG.....",
      "..JJJ####IIIIII....GGGG.....",
      ".........IIIIII....GGGG.....",
      ".........IIIIII......#......",
      "............#........#......",
      "............#........#......",
      "..........FFFFF#######......",
      "..........FFFFF.............",
      "..........FFFFF.............",
      "............#...............",
      "..HHH.......#.....EEEE......",
      "..HHH####DDDDD####EEEE......",
      ".........DDDDD....EEEE......",
      "...........#................",
      "..CCC.....BBBBB.............",
      "..CCC#####BBBBB.............",
      "..........BBBBB.............",
      "............#...............",
      "...........AAA..............",
      "...........AAA..............",
      "............................",
    ];
    const links: Link[] = [
      [12, 18, "south", "open"],
      [12, 17, "south", "open"],
      [4, 16, "east", "open"],
      [9, 16, "east", "open"],
      [11, 15, "north", "open"],
      [11, 13, "south", "door", { look: "iron" }],
      [13, 12, "east", "open"],
      [17, 12, "east", "open"],
      [4, 12, "east", "open"],
      [8, 12, "east", "secret"],
      [12, 12, "north", "door", { look: "studded" }],
      [12, 9, "south", "open"],
      [14, 7, "east", "open"],
      [21, 3, "south", "door", { look: "arched" }],
      [12, 7, "north", "open"],
      [12, 4, "south", "door", { look: "double" }],
      [9, 2, "west", "open"],
      [4, 2, "east", "locked", { key: emberKey, look: "iron" }],
    ];
    const rooms: Record<string, Room> = {
      A: {
        id: "tube-mouth",
        name: "The lava-tube mouth",
        description: "A round tunnel of black glassy rock running down into the mountain, warm as an oven. Ash drifts in the air, and far below, a red glow pulses like a slow heartbeat.",
        notes: "The way in and out.",
      },
      B: {
        id: "obsidian-bridge",
        name: "The obsidian bridge",
        description: "A cavern split by a river of lava, crossed by a bridge of black glass. Hounds made of smoke and embers pace on it, and their eyes turn to you all together.",
        notes: "Hellhounds, set to guard the bridge. The bones of earlier heroes lie scorched at its foot.",
        encounter: enc([["hellhound_4", 4]], { lair: true, seen: true }),
        features: [cache("scorched-bones", "Scorched bones at the bridge's foot, and a melted purse.", { coins: { gp: 3000 } })],
      },
      C: {
        id: "fire-pools",
        name: "The fire pools",
        description: "Pools of bubbling lava in a low cave, and long burning shapes basking in them like lizards in the sun: salamanders, flames for scales and fire for eyes.",
        notes: "Flame salamanders. Fire opals grow in the cooled rock at the pools' edges.",
        encounter: enc([["flame_salamander", 2]], { lair: true, seen: true }),
        features: [cache("fire-opals", "Fire opals in the cooled rock.", { valuables: gems(8, "Fire opal", 1000) })],
      },
      D: {
        id: "forge",
        name: "The forge of the Hand",
        description:
          "A forge cut into the rock and fed by the lava itself: anvils, a smelter, racks of blackened swords. Masked zealots of the Ashen Hand turn from the anvils, hammers in hand, and the leader lifts a sword still glowing from the forge.",
        notes: "Six zealots. The cult's gold, cast into ingots, is stacked by the smelter.",
        encounter: enc([[ashguard, 6]], { seen: true, aware: true }),
        features: [cache("gold-ingots", "Gold ingots stacked by the smelter.", { coins: { gp: 5000 }, valuables: Array.from({ length: 10 }, () => jewel("Gold ingot", 1000, 50)) })],
      },
      E: {
        id: "cinder-gallery",
        name: "The cinder gallery",
        description: "A gallery lined with statues of black rock in the shapes of kneeling men, their faces turned to the north. As you pass, they stand up.",
        notes: "Rock living statues. Their eyes are gems.",
        encounter: enc([["rock_living_statue", 3]], { lair: true, seen: true }),
        features: [cache("statue-eyes", "The statues' gem eyes.", { valuables: gems(6, "Smoky topaz", 1000) })],
      },
      F: {
        id: "hall-of-the-bound",
        name: "The hall of the bound",
        description:
          "A great hall where chains as thick as a man's waist run from the walls to an altar of brass. Bound to the altar is a creature of fire and smoke, twelve feet tall, who smiles as you come in. The chains fall away.",
        notes: "A lesser efreet, bound by the cult to guard the way to the sanctum; its brass coffer sits on the altar.",
        encounter: enc([["efreeti_lesser", 1]], { lair: true, seen: true }),
        features: [cache("brass-coffer", "The efreet's brass coffer.", { coins: { gp: 10000 }, valuables: [jewel("Brass and ruby lamp", 8000, 20)] })],
      },
      G: {
        id: "companions-crypt",
        name: "The companions' crypt",
        description:
          "A crypt of eight stone biers, the tombs of the heroes who went down into the Deep with Aldous Fenwright two hundred years ago and never came out. Pale shapes rise from them, crying out in voices like wind.",
        notes: "Wraiths: Fenwright's companions, twisted by two centuries beside the King. Their grave goods are on the biers.",
        encounter: enc([["wraith", 4]], { lair: true, seen: true }),
        features: [cache("hero-goods", "The heroes' grave goods.", { valuables: Array.from({ length: 6 }, () => jewel("Hero's gold torc", 1500, 10)) })],
      },
      H: {
        id: "fenwright-vault",
        name: "Fenwright's vault",
        description:
          "A small cool room behind a hidden door, the air sweet and still: a writing table, a stone bench, a statue of an old man with a staff. Aldous Fenwright's vault, sealed for two hundred years.",
        notes: "Behind a secret door in the forge's west wall. Fenwright left his fortune and his ring here.",
        features: [
          cache("fenwright-chest", "Fenwright's iron-bound chest, under the bench.", { coins: { gp: 15000 }, valuables: gems(5, "Ruby", 2000), magic: ["ring_of_fire_resistance"], hidden: true }),
        ],
      },
      I: {
        id: "ash-sanctum",
        name: "The Ash-Seer's sanctum",
        description:
          "A cavern over a pit of fire. Below, in the glow, something vast lies coiled and sleeping, its breath making the whole mountain sigh. On an altar of black glass at the pit's edge, a sixth wardstone burns blue, and there are five empty sockets around it. A woman wrapped in smoke turns from it, and two great hellhounds rise at her side.",
        notes: "Morwen the Ash-Seer and her hounds. The sixth wardstone, the ember key, and her treasures. Below, the Ashen King sleeps on.",
        encounter: enc(
          [
            [morwen, 1, [40]],
            ["hellhound_5", 2],
          ],
          { lair: true, seen: true, aware: true, stance: "attacks", fixed: true },
        ),
        features: [
          cache("glass-altar", "The black glass altar, and Morwen's treasures.", { coins: { gp: 10000 }, valuables: [jewel("Crown of ash and rubies", 12000, 20)], items: [stones[5]!, emberKey] }),
        ],
      },
      J: {
        id: "cult-hoard",
        name: "The hoard of the Hand",
        description: "Behind an iron door, the hoard of the Ashen Hand: a hundred years of tithes from its faithful, in heaped chests and jewels.",
        notes: "Locked; Morwen has the ember key.",
        features: [cache("cult-chests", "The cult's chests.", { coins: { gp: 40000, pp: 6000 }, valuables: gems(10, "Black pearl", 1500) })],
      },
    };
    const pieces: Site["pieces"] = {
      A: ["Ash and glassy rubble in the lava tube.", [",..,..", "..M..,", ",.....", "..@..,"]],
      B: ["The black glass bridge across the lava river; the river's banks are impassable rock.", ["##......##", "#........#", "....M.....", "..........", "#...@....#", "##......##"]],
      C: ["The fire pools.", ["~~..~~", "~~M.~~", "~~...@", "~~..~~"]],
      D: ["Anvils and the lava-fed hearths; crates of blackened swords.", ["N.HH.N.OO.", "...M......", "....@.....", "XX....N.XX"]],
      E: ["The kneeling statues along both walls.", ["S.S.S.S.", "...M....", "@.......", "........", "..,.....", "S.S.S.S."]],
      F: ["The brass altar and its great chains, pillars down the hall.", ["~..AA..~..", "..........", "P...M....P", "..........", "P...@....P", "~........~"]],
      G: ["The heroes' biers.", ["AA..AA..", "........", "%..M...%", "........", "AA.@..AA", "%......%"]],
      H: ["Fenwright's table and bench, and his statue.", ["T..TT.", "M.....", ".....@", "S....S"]],
      I: [
        "The black glass altar at the pit's edge, braziers, pillars round the cavern.",
        ["B....AA....B", "............", "P....AA....P", "......M.....", "............", "P..........P", ".....@......", "B..........B"],
      ],
      J: ["The cult's chests.", ["XXOO.X", "......", "M....@", "XX..OO"]],
    };
    site(d, l, { id: d.id, map, rooms, links, pieces, entrance: [12, 20], exit: "south" });
    l.wandering = wandering("ember-deep", "Ember Deep wanderers", [
      ["Hellhounds", "hellhound_5", "1d2"],
      ["Hellhounds", "hellhound_5", "1d2"],
      ["Fire beetles", "fire_beetle", "2d4"],
      ["A wraith", "wraith", "1d2"],
      ["A salamander", "flame_salamander", "1d2"],
      ["Zealots of the Hand", "veteran_3", "1d4+1"],
    ]);
    bx.levels![`${d.id}:1`]!.fixtures = { "12,19:west": "plaque", "11,1:north": "sconce", "13,1:north": "sconce" };
    chapter(6, {
      name: "The Sixth Wardstone",
      offer: "The fifth stone's light pointed at Mount Cinder, where Morwen the Ash-Seer keeps the last stone over the Ashen King's sleep.",
      done: "The sixth stone is home.",
      find: ["Go down into the Ember Deep", "obsidian-bridge"],
      boss: ["Defeat Morwen the Ash-Seer", morwen],
      stoneNote: "The sixth wardstone, the last. It is hot in the hand, and it hums.",
      xp: 3000,
    });
    events.push(
      {
        id: "e-arrive",
        name: "The Ember Deep",
        trigger: { on: "area", ...area(d.id, "tube-mouth") },
        steps: [
          text("The heat comes up the tunnel like breath from an open oven. With it, very faint, comes a sound: something vast, breathing slowly in its sleep.", "The Ember Deep", {
            scene: "magic_portal",
          }),
        ],
      },
      {
        id: "e-plaque",
        name: "Fenwright's stone",
        trigger: { on: "action", label: "Read the carved stone", where: { dungeon: d.id, level: 1, wall: "12,19:west" } },
        steps: [
          text(
            "Letters cut deep and sure, by magic rather than a chisel: 'I, ALDOUS FENWRIGHT, WENT DOWN. IF I DO NOT COME UP, MY GOLD LIES BEHIND THE FORGE'S WESTERN WALL, FOR WHOEVER FINISHES MY WORK.'",
            "Fenwright's stone",
          ),
          flag("fenwright.read"),
        ],
      },
      {
        id: "e-forge",
        name: "The forge",
        trigger: { on: "area", ...area(d.id, "forge") },
        conditions: [isSet("fenwright.read")],
        steps: [text("'Behind the forge's western wall,' Fenwright wrote. The west wall here is smooth, worked stone, not raw rock.")],
      },
      {
        id: "e-bound",
        name: "The efreet",
        trigger: { on: "area", ...area(d.id, "hall-of-the-bound") },
        steps: [text("'Free,' the efreet says, stretching. 'The witch said I would be free if I killed whoever came. I have been bound a long time, little ones. Let me enjoy this.'")],
      },
      {
        id: "e-crypt",
        name: "The companions",
        trigger: { on: "area", ...area(d.id, "companions-crypt") },
        steps: [text("Carved on the biers are names: Sir Edric, Mira of the Downs, Brother Tam... the friends who went down with Fenwright. What rises from the biers no longer remembers them.")],
      },
      {
        id: "e-morwen",
        name: "Morwen",
        trigger: { on: "area", ...area(d.id, "ash-sanctum") },
        steps: [
          text("'Five sockets,' says Morwen the Ash-Seer, 'and you have brought me not one stone. No matter. I will wake him with your blood instead.'", "Morwen the Ash-Seer", { monster: morwen }),
        ],
      },
      {
        id: "e-hoard",
        name: "The hoard",
        trigger: { on: "area", ...area(d.id, "cult-hoard") },
        steps: [text("A hundred years of the Ashen Hand's tithes, heaped to the ceiling.", "The hoard of the Hand", { scene: "treasure_hoard" })],
      },
    );
    bx.art!.monsters![morwen] = "medium";
    bx.art!.monsters![ashguard] = "veteran";
    bx.art!.areas![`${d.id}:1:ash-sanctum`] = `monster:${morwen}`;
    bx.art!.areas![`${d.id}:1:hall-of-the-bound`] = "monster:efreeti_lesser";
  }

  // ==== Brackenford ===================================================================================
  // The Undercroft is under the town; Mount Cinder is a long day's walk.
  p.town.travel_turns = Object.fromEntries(p.dungeons.map((d) => [d.id, { undercroft: 1, thornwood: 3, barrow: 4, rimefang: 6, varnholt: 5, "ember-deep": 8 }[d.id] ?? 3]));
  p.triggers.push(...triggers);
  p.quests.push(...quests);
  p.quests.unshift({
    id: "wardring",
    name: "The Six Wardstones",
    activation: { pattern: { pattern_type: "flag_set", key: "quest.wardring", value: true }, conditions: [] },
    objectives: STONE_NAMES.map((n, i) => ({
      id: `ward${i + 1}`,
      name: `Bring home the ${n.toLowerCase()}`,
      // The last completes the adventure, so it waits for the ceremony to finish (it sets "wardring.done").
      when: { pattern: { pattern_type: "flag_set", key: i < 5 ? `ward${i + 1}.set` : "wardring.done", value: true }, conditions: [] },
      hidden: i > 0,
      reveal_when: i > 0 ? { pattern: { pattern_type: "flag_set", key: `ch${i + 1}.open`, value: true }, conditions: [] } : null,
      narrative: null,
    })) as unknown as QuestSpec["objectives"],
    rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 1000 }],
    completion: "all",
    concludes_adventure: true,
    narrative: narrative({
      offer: "Warden Elspeth asked us to bring the six wardstones home to the Wardring.",
      completion: "All six wardstones burn in the Wardring, and far away under Mount Cinder something vast settles back into sleep.",
      speaker: "Warden Elspeth",
    }),
  });

  bx.title = { subtitle: "Six dungeons in turn for six characters, from first level to seventh", credits: "Written for BX.", icon: "eye" };
  bx.start_text =
    "Brackenford, where the Bracken bends under the hills. For two hundred years six wardstones have shone in the standing stones on the green, and the town hardly thought about them. Three nights ago, on the dark of the moon, all six were prised from their sockets and carried off. Since then ash has fallen with the rain, the hearths won't burn hot, and the old folk say the Ashen King is turning over in his sleep under Mount Cinder. Warden Elspeth keeps the Wardring, and she is looking for anyone brave enough to bring the stones home.";
  bx.npcs = {
    elspeth: { name: "Warden Elspeth", portrait: { preset: "sage", hair: "#c8c0b0" } },
    tolliver: { name: "Bram Tolliver", portrait: { preset: "innkeeper", hair: "#6a4a2a" } },
    halvard: { name: "Captain Halvard", portrait: { preset: "captain", hair: "#3a3a3a" } },
    nell: { name: "Nell Ashby", portrait: { preset: "apprentice", hair: "#c06a2a" } },
    ...bx.npcs,
  };
  // The quest track on the town screen: each dungeon opens when the stone before it comes home.
  const SEALED = [
    "Speak with Warden Elspeth at the Wardring first.",
    "Somewhere to the west. The first wardstone, set in its socket, will show the way.",
    "The second wardstone will show the way.",
    "The third wardstone will show the way.",
    "The fourth wardstone will show the way.",
    "The fifth wardstone will show the way.",
  ];
  bx.dungeons = Object.fromEntries(
    WARD_DUNGEONS.map((id, i) => [id, { label: `Chapter ${i + 1}`, opens_when: [isSet(i === 0 ? "quest.wardring" : `ch${i + 1}.open`)], done_when: [isSet(`ward${i + 1}.set`)], sealed: SEALED[i]! }]),
  );
  bx.rumours = [
    { text: "Brother Malk, the bell-ringer, hasn't rung the bells since the night the stones went. Nobody's seen him." },
    { text: "There's kobolds in the drains under the tannery. My cousin saw one steal a whole ham." },
    { text: "Gnolls in the Thornwood. The charcoal burners haven't come to market in a month." },
    { text: "The barrow on the downs is open. The shepherds saw lights in it, and now they won't graze up there." },
    { text: "A white dragon lives in the Rimefangs. My granddad saw her once, flying over the snow like a cloud." },
    { text: "Castle Varnholt's old lord died last winter, and the knight who took the castle has strange friends: big ones." },
    { text: "They say Aldous Fenwright went down into Mount Cinder himself to bind the King, and never came out." },
    { text: "The stones talk to each other, my nan says. Put one back and it'll show you where its brother is." },
  ];

  // The ceremonies: a stone set in its socket, the town's reaction, and the next chapter opened.
  const CEREMONY: [title: string, text: string, elspeth: string][] = [
    [
      "The first stone",
      "Warden Elspeth sets the first wardstone into its socket, and it catches with a sound like a bell. Blue light fills the stone, and the ash stops falling. Then a thread of light runs out of the socket, low over the rooftops, west to the dark line of the Thornwood. Half the town has come out to see. A woman starts clapping, and then everyone is.",
      "It's showing us the next. West, into the Thornwood: and Malk's letter said a witch named Nettle has it. Rest first. Spend your silver. Then go.",
    ],
    [
      "The second stone",
      "The second stone clicks into its socket beside the first, and the river, which has run grey with ash for a month, runs clear by evening. The second stone's light points north, to the long mound of the Barrow of Aldermere on the downs. Children follow you across the green, playing at wardens and gnolls.",
      "North, to the barrow of the old kings. Nettle's charm named a Sister Vey. Take holy water, and silver if you can find it: the dead won't stay dead around that one.",
    ],
    [
      "The third stone",
      "The third stone goes into the Wardring, and that night the town's dogs stop howling for the first time in a month. Its light runs north and up, far up, to the snow on the Rimefang mountains. The Bent Oar stays open till dawn, and someone has made up a song about you. It is not a good song, but everyone sings it.",
      "The Rimefangs. Vey's journal says a dragon lies on the fourth. A dragon. Captain Halvard will want to talk to you before you go.",
    ],
    [
      "The fourth stone",
      "The fourth stone burns in the Wardring, and the warmth comes back into Brackenford's hearths. Its light points east, along the road, to a crag with a castle on it: Castle Varnholt. The town council meets on the green and votes you the freedom of Brackenford, and the Reeve's speech goes on so long that Bram Tolliver brings out beer.",
      "Varnholt. Sir Varn, the man who holds it, sat at my table at midwinter. He was planning to burn us even then. Be careful in that place.",
    ],
    [
      "The fifth stone",
      "The fifth stone goes in, and the Wardring blazes so bright that it lights the whole green at midnight. Only one socket is dark now. Its light runs south, straight and hard, to the smoking peak of Mount Cinder. The whole town comes out with candles and stands in the square, and nobody says much.",
      "One more. Morwen has it, under the mountain, right over the King. If she lays it on her altar with the others, he wakes. She has no others now. You took them. Go and take the last.",
    ],
    [
      "The sixth stone",
      "Warden Elspeth's hands shake as she sets the last stone into its socket. For a moment nothing happens. Then all six blaze at once, a ring of blue fire on the green, and far to the south, Mount Cinder gives one long sigh, and its smoke thins and stops. The Ashen King sleeps. Every bell in Brackenford is ringing.",
      "It's done. Two hundred years, and it's done again, and this time it was you. Brackenford won't forget it. I'll see to that.",
    ],
  ];
  CEREMONY.forEach(([title, words, elspeth], i) => {
    const n = i + 1;
    events.push({
      id: `ceremony-${n}`,
      name: `The ${STONE_NAMES[i]} is set`,
      trigger: { on: "flag", key: `ward${n}.set` },
      steps: [
        text(words, title, { item: stones[i]! }),
        referee({ command_type: "remove_item", source: null, character_id: "@holder", item_id: stones[i]!, quantity: 1 }),
        say("elspeth", elspeth),
        grantGold(100 * n),
        flag("chapter", n),
        ...(n < 6
          ? [flag(`ch${n + 1}.open`), journal(`The ${STONE_NAMES[i]!.toLowerCase()} is home in the Wardring. Its light points to the next: ${WARD_TARGETS[i]}.`, "elspeth")]
          : [journal("All six wardstones are home. The Ashen King sleeps.", "elspeth"), flag("wardring.done")]),
      ],
    });
  });

  // Warden Elspeth gives the quest, and tells the party where the next stone is.
  const progress = (lines: string[], before: Step[]): Step[] =>
    byProgress(
      lines.map((line, i) => [[isSet(`ward${6 - i}.set`)], [say("elspeth", line)]] as [Condition[], Step[]]),
      before,
    );
  events.push({
    id: "elspeth",
    name: "Warden Elspeth",
    trigger: { on: "action", label: "Go to the Wardring", where: "town" },
    repeatable: true,
    steps: progress(
      [
        "Look at them. All six. I come out here at night just to look at them. Thank you, all of you.",
        "Mount Cinder. Morwen has the last stone over the King himself. Take fire-proof charms if you can get them, and everything else you can carry.",
        "Castle Varnholt, east along the road. Sir Varn has the fifth, and ogres to keep it.",
        "The Rimefangs, north. A dragon lies on the fourth. Dress warm, and take more rope than you think.",
        "The Barrow of Aldermere, north on the downs. Vey is a necromancer. Take holy water.",
        "The Thornwood, west. A witch named Nettle has the second.",
      ],
      [
        {
          do: "if",
          when: [isSet("quest.wardring")],
          then: [
            say(
              "elspeth",
              "The first stone went down into the Undercroft, under the tannery quarter; the drain-men saw kobolds carrying something that glowed. The way in is the outfall arch under the tannery wharf.",
            ),
          ],
          else: [
            say(
              "elspeth",
              "Six sockets, and six stones gone. Aldous Fenwright set them here two hundred years ago, my many-times grandfather, to keep the Ashen King asleep under Mount Cinder. Without them he wakes. Not tomorrow, maybe not this year. But he wakes.",
            ),
            {
              do: "ask",
              npc: "elspeth",
              text: "Each stone, set back in its socket, will show us where the next one is. The first went down into the Undercroft, under our own feet. Will you bring them home?",
              choices: [
                {
                  label: "We'll bring them home.",
                  steps: [
                    flag("quest.wardring"),
                    flag("ch1.open"),
                    flag("chapter", 0),
                    journal("Warden Elspeth asked us to bring home the six wardstones stolen from the Wardring. The first went down into the Undercroft, under the tannery quarter.", "elspeth"),
                    say(
                      "elspeth",
                      "Then go with my blessing, and Fenwright's. The outfall arch under the tannery wharf is the way in. And the town will pay a hundred crowns a stone, for what it's worth.",
                    ),
                  ],
                },
                {
                  label: "Who took them?",
                  steps: [
                    say(
                      "elspeth",
                      "A cult. They call themselves the Ashen Hand, and they mean to wake the King. Somebody in this town helped them; nobody else could have got into the ring at night without the watch seeing.",
                    ),
                  ],
                },
                { label: "Not yet.", steps: [say("elspeth", "Don't wait too long. The ash is getting thicker.")] },
              ],
            },
          ],
        },
      ],
    ),
  });

  // The town's talk, as the stones come home: the innkeeper, the captain of the watch, and the smith's daughter.
  const talk = (npc: string, lines: string[], first: string): Step[] =>
    byProgress(
      lines.map((line, i) => [[isSet(`ward${6 - i}.set`)], [say(npc, line)]] as [Condition[], Step[]]),
      [say(npc, first)],
    );
  events.push(
    {
      id: "tolliver",
      name: "Bram Tolliver",
      trigger: { on: "action", label: "Talk to Bram Tolliver at the Bent Oar", where: "town" },
      repeatable: true,
      steps: talk(
        "tolliver",
        [
          "I've had the sign painted over. It's the Six Stones now, not the Bent Oar, and there's a table in the corner with your names carved on it. Nobody else sits there. Nobody.",
          "The whole town's waiting on you. Folk come in and drink and look south at the mountain and don't talk. Bring it home, friends.",
          "Freedom of the town! You'll never buy a drink in here again, and I'll tell you, I'm counting on you not to make me regret it.",
          "Have you heard the song? Course you have, they sing it every night. Nine verses. The dragon gets four of them.",
          "There, you see? River's running clear. The millers are back at work, and the millers drink. You're good for business.",
          "That was you in the drains? Rat-King, they're calling him. First round's on the house, heroes. Just the first.",
        ],
        "What'll it be? Don't mind the ash in the beer; everything's got ash in it these days. Folk say the stones were taken by somebody from the town. I don't like to think it.",
      ),
    },
    {
      id: "halvard",
      name: "Captain Halvard",
      trigger: { on: "action", label: "Visit Captain Halvard at the watch-house", where: "town" },
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [isSet("ward2.set"), notSet("halvard.gift")],
          then: [
            say("halvard", "The barrow, Elspeth says, and a necromancer in it. I went to the temple and leaned on the priests till they gave me these. Blessed this morning."),
            grantItem("holy_water", 6),
            flag("halvard.gift"),
            journal("Captain Halvard gave us six vials of holy water from the temple before we went to the barrow.", "halvard"),
          ],
          else: talk(
            "halvard",
            [
              "Mount Cinder's quiet. First time in my life I've seen it without smoke. I'd salute you, but my arm's not what it was.",
              "If you don't come back from the mountain, I'll take the watch up there myself. Eleven men and a dog. So come back.",
              "Varn's gone? I'd have given a year's pay to see it. Sir Kell says you fought like the old lord's guard.",
              "My lads call you the Wardens now. The kids in the street play at being you.",
              "The barrow, now? Better you than me. I'll double the night watch till you're back.",
              "Kobolds in the drains, and Malk with them all along. Thirty years he rang our bells. I'm sorry I doubted you lot.",
            ],
            "The Watch? Twelve men and a dog, against a cult and gods know what. Whoever took the stones knew how to get past my men, and that means they were from the town.",
          ),
        },
      ],
    },
    {
      id: "nell",
      name: "Nell Ashby",
      trigger: { on: "action", label: "Talk to Nell at the smithy", where: "town" },
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [isSet("ward2.set"), notSet("nell.gift")],
          then: [
            say("nell", "Da and me made you these, for the barrow! Silver, the real thing, from the coins the Reeve gave us for the gate. Da says werethings and haunts can't abide it."),
            grantItem("silver_dagger", 3),
            grantItem("silver_tipped_arrow", 20),
            flag("nell.gift"),
            journal("Nell Ashby and her father forged us three silver daggers and a sheaf of silver-tipped arrows.", "nell"),
          ],
          else: talk(
            "nell",
            [
              "When I grow up I'm going to be a Warden like you. Da says I can't. Da's wrong.",
              "Is it true there's a fire king under the mountain? Bring me back a scale off him. Just a little one.",
              "A DRAGON! Was it big? Was it bigger than the mill? I bet it was bigger than the mill.",
              "Were there really dead kings? Did the silver work? Did it? I knew it would!",
              "Da says to rub the silver with salt so it doesn't tarnish. Don't forget!",
              "You killed the Rat-King! Everyone says so. Can I hold your sword? Just for a minute?",
            ],
            "Are you going after the stones? Can I come? I can carry things. Da says no. Da always says no.",
          ),
        },
      ],
    },
  );
  bx.events = events;
  for (const s of stones) bx.art.items![s] = "gem";
  return { doc, bx };
}
