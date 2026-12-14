// The Sunstone of Wickhollow: BX's showcase module. A village, and a three-level dungeon under the
// ruined keep on the hill: a goblin den in the cellars, a dwarven silver mine below it, and the
// Hollow King's temple at the bottom, where an ogre chained by the cult guards the stolen Sunstone.
//
// The maps are drawn as text: one character per cell, a letter for each room and `#` for
// passages, `.` for rock. Cells of the same room open onto each other, and so do passage cells;
// every other way through (an opening, a door, a lock, a secret door) is listed by hand. Like the
// editor's generated levels (src/editor/layout.ts), rooms stand in solid rock and are joined by
// passages: no room touches another, and a passage touches a room only where a link joins them, so
// no wall has floor on both sides. `draw` refuses a map that breaks this. The test
// in test/sunstone.test.ts builds the module from this file with the engine's own monsters, checks
// it, and writes src/game/adventures/sunstone.bxmod.json, which the game installs.
//
// Treasure is placed by hand, so each level's haul is known: enough, brought back to town, for a
// party of six to gain a level per dungeon level (a fighter's 2,000 XP, then 2,000, then 4,000).
import type { AdventureDocument } from "../../engine/api";
import type { AreaSpec, Coins, DungeonSpec, WanderingTable, FeatureSpec, KeyedEncounter, LevelSpec, QuestSpec, TrapSpec, TriggerSpec, ValuableSpec } from "../../engine/bxapi";
import { addLevel, addStairs, blankAdventure, customCopy, type Dir, type EdgePaint, paintEdge, payloadOf, setDoor } from "../../editor/model";
import { emptySidecar } from "../../module/bxmod";
import type { BxEvent, LevelDressing, Pic, Sidecar, Step } from "../../module/sidecar";
import { edgeKey } from "../../view3d/map";
import { switchFlag } from "../../view3d/wall-looks";

export const SUNSTONE_NAME = "The Sunstone of Wickhollow";
const D = "greymantle";

/** The engine's templates the module copies: monsters for its named foes, a gear item for its own items. */
export interface Templates {
  goblin: Record<string, unknown>;
  acolyte: Record<string, unknown>;
  ogre: Record<string, unknown>;
  gear: Record<string, unknown>;
}

// ---- Building blocks --------------------------------------------------------------------------

const coins = (c: Partial<Coins> = {}): Coins => ({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...c });
const gem = (name: string, value_gp: number, phrase = ""): ValuableSpec => ({ id: "", kind: "gem", name, phrase, value_gp, weight_coins: 0 });
const jewel = (name: string, value_gp: number, weight_coins = 10, phrase = ""): ValuableSpec => ({ id: "", kind: "jewellery", name, phrase, value_gp, weight_coins });

interface CacheOpts {
  notes?: string;
  cell?: [number, number];
  items?: string[];
  magic?: string[];
  coins?: Partial<Coins>;
  valuables?: ValuableSpec[];
  trap?: TrapSpec;
  hidden?: boolean;
  guarded?: boolean;
}
export function cache(id: string, description: string, o: CacheOpts = {}): FeatureSpec {
  return {
    id,
    kind: "treasure_cache",
    description,
    description_when: [],
    description_emptied: "",
    use: null,
    referee_notes: o.notes ?? "",
    cell: o.cell ?? null,
    item_ids: o.items ?? [],
    magic_item_ids: o.magic ?? [],
    magic_items: [],
    coins: coins(o.coins),
    valuables: o.valuables ?? [],
    trap: o.trap ?? null,
    hidden: o.hidden ?? false,
    guarded: o.guarded ?? true,
  };
}

type Line = [template: string, count: number | string, hp?: number[]];
interface EncOpts {
  aware?: boolean;
  lair?: boolean;
  stance?: KeyedEncounter["stance"];
  fixed?: boolean;
  seen?: boolean;
  feet?: number;
}
/** A keyed encounter whose treasure is placed by hand: no rolled hoard, nothing rolled on the bodies. */
export function enc(lines: Line[], o: EncOpts = {}): KeyedEncounter {
  const monsters = lines.map(([template_id, n, hp]) => ({
    template_id,
    count_fixed: typeof n === "number" ? n : null,
    count_dice: typeof n === "string" ? n : null,
    hit_points: hp ?? null,
    leader_line: null,
  }));
  return {
    monsters: monsters as KeyedEncounter["monsters"],
    alignment: null,
    aware: o.aware ?? false,
    stance: o.stance ?? null,
    hoard: false,
    carried_treasure: false,
    requires: null,
    party_aware: o.seen ?? false,
    stance_fixed: o.fixed ?? false,
    distance_feet: o.feet ?? null,
    in_lair: o.lair ?? false,
  };
}

interface Effect {
  damage?: string;
  volley?: string;
  save?: "death" | "wands" | "paralysis" | "breath" | "spells";
  half?: boolean;
  fall?: number;
  to?: { level: number; at: [number, number]; facing: Dir };
}
function trap(kind: "room" | "treasure", trigger: "enter" | "open" | "leave", e: Effect, o: { party?: boolean; chance?: number; resets?: boolean; from?: [number, number] } = {}): TrapSpec {
  return {
    kind,
    trigger,
    affects: o.party ? "party" : "triggerer",
    chance_in_six: o.chance ?? 2,
    resets: o.resets ?? false,
    effect: {
      damage_dice: e.damage ?? null,
      volley_dice: e.volley ?? null,
      save: e.save ? { category: e.save, modifier: 0, on_save: e.half ? "half" : "negates" } : null,
      kills: false,
      poison: false,
      condition: null,
      condition_duration_dice: null,
      condition_duration_amount: null,
      condition_duration_unit: null,
      fall_feet: e.fall ?? null,
      transition: e.to ? { kind: "chute", position: o.from ?? [0, 0], side: null, to_dungeon_id: D, to_level_number: e.to.level, to_position: e.to.at, to_facing: e.to.facing, requires: null, hidden: false } : null,
      manual: null,
    },
  };
}

/** A wandering-monster table for one level: a d6, one row per entry. */
function wandering(id: string, level: number, rows: [name: string, monster: string, dice: string][]): LevelSpec["wandering"] {
  const table: WanderingTable = {
    id,
    label: `Level ${level} wanderers`,
    min_level: level,
    max_level: level,
    dice: "1d6",
    rows: rows.map(([name, monster, dice], i) => ({ roll: i + 1, roll_max: null, name, entry: { kind: "monster", monster_ids: [monster], variant_dice: null }, count_dice: dice, count_fixed: null, requires: null })),
    overrides_applied: [],
  };
  return { chance_in_six: 1, interval_turns: 2, table, enabled: true };
}

export interface Room {
  id: string;
  name: string;
  description: string;
  notes?: string;
  encounter?: KeyedEncounter;
  features?: FeatureSpec[];
  trap?: TrapSpec;
}
export type Link = [x: number, y: number, dir: Dir, paint: EdgePaint, door?: { key?: string; look?: string; stuck?: boolean }];

/**
 * Lay a level out from its text map. Rooms are letters, passages `#`, rock `.`. Cells of one room
 * open onto each other, and passage cells onto passage cells; `links` adds every other way through.
 */
export function draw(l: LevelSpec, rows: string[], rooms: Record<string, Room>, links: Link[], dress: LevelDressing) {
  l.width = rows[0]!.length;
  l.height = rows.length;
  l.edges = {};
  l.areas = [];
  const at = (x: number, y: number) => rows[y]?.[x] ?? ".";
  for (const [i, row] of rows.entries()) if (row.length !== l.width) throw new Error(`Row ${i} of level ${l.number} is ${row.length} wide, not ${l.width}.`);
  for (let y = 0; y < l.height; y++) {
    for (let x = 0; x < l.width; x++) {
      const c = at(x, y);
      if (c === ".") continue;
      if (c !== "#" && !rooms[c]) throw new Error(`Level ${l.number} has no room "${c}".`);
      for (const [dir, nx, ny] of [["east", x + 1, y], ["south", x, y + 1]] as const) if (at(nx, ny) === c) paintEdge(l, x, y, dir, "open");
    }
  }
  for (const [letter, r] of Object.entries(rooms)) {
    const cells: [number, number][] = [];
    for (let y = 0; y < l.height; y++) for (let x = 0; x < l.width; x++) if (at(x, y) === letter) cells.push([x, y]);
    if (!cells.length) throw new Error(`Room "${letter}" (${r.name}) isn't on level ${l.number}'s map.`);
    const area: AreaSpec = {
      id: r.id,
      name: r.name,
      description: r.description,
      description_when: [],
      referee_notes: r.notes ?? "",
      cells: cells as AreaSpec["cells"],
      encounter: r.encounter ?? null,
      features: r.features ?? [],
      trap: r.trap ?? null,
      treasure: null,
    };
    l.areas.push(area);
  }
  dress.doors ??= {};
  for (const [x, y, dir, paint, door] of links) {
    const [nx, ny] = dir === "north" ? [x, y - 1] : dir === "south" ? [x, y + 1] : dir === "east" ? [x + 1, y] : [x - 1, y];
    if (at(x, y) === "." || at(nx, ny) === ".") throw new Error(`Level ${l.number}: the link at ${x},${y} ${dir} leads into rock.`);
    if (!paintEdge(l, x, y, dir, paint)) throw new Error(`Level ${l.number}: the link at ${x},${y} ${dir} changed nothing.`);
    const key = edgeKey(x, y, dir);
    if (door?.key) setDoor(l, key, { key_item_id: door.key });
    if (door?.stuck) setDoor(l, key, { stuck: true });
    if (door?.look) dress.doors[key] = door.look;
  }
  // No wall of no thickness: floor cells side by side are always joined, and rooms never touch.
  for (let y = 0; y < l.height; y++)
    for (let x = 0; x < l.width; x++)
      for (const [dir, nx, ny] of [["east", x + 1, y], ["south", x, y + 1]] as const) {
        const [a, b] = [at(x, y), at(nx, ny)];
        if (a === "." || b === "." || a === b) continue;
        if (a !== "#" && b !== "#") throw new Error(`Level ${l.number}: rooms "${a}" and "${b}" touch at ${x},${y} ${dir}; put rock and a passage between them.`);
        if (!l.edges[edgeKey(x, y, dir)]) throw new Error(`Level ${l.number}: a passage runs along room "${a === "#" ? b : a}" at ${x},${y} ${dir}, with no link.`);
      }
}

/** A door-state command for an event: open a door and unlock it, or shut and lock it again. */
const doorState = (level: number, x: number, y: number, direction: Dir, open: boolean, extra: { discovered?: boolean } = {}) => ({
  command_type: "set_door_state",
  source: null,
  dungeon_id: D,
  level_number: level,
  x,
  y,
  direction,
  open,
  wedged: null,
  discovered: extra.discovered ?? true,
  unlocked: open,
  held_turns: null,
  hold_caster_level: null,
  wizard_lock_level: null,
});
const area = (level: number, id: string) => ({ dungeon: D, level, area: id });
const say = (npc: string, text: string): Step => ({ do: "say", npc, text });
const text = (t: string, title?: string, pic?: Pic): Step => ({ do: "text", text: t, ...(title ? { title } : {}), ...(pic ? { pic } : {}) });
const flag = (key: string, value: string | number | boolean = true): Step => ({ do: "flag", key, value });
const journal = (t: string, npc?: string): Step => ({ do: "journal", text: t, ...(npc ? { npc } : {}) });
const referee = (command: Record<string, unknown> & { command_type: string }): Step => ({ do: "referee", command });
const grantItem = (item_id: string, quantity = 1): Step => referee({ command_type: "grant_item", source: null, character_id: "@first", item_id, quantity, spell_ids: [] });
const notSet = (f: string) => ({ flag: f, set: true as const, not: true });
const isSet = (f: string) => ({ flag: f, set: true as const });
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

// ---- The module ---------------------------------------------------------------------------------

export function buildSunstone(t: Templates): { doc: AdventureDocument; bx: Sidecar } {
  const doc = blankAdventure(SUNSTONE_NAME);
  const p = payloadOf(doc);
  p.description =
    "For a hundred years the Sunlantern on Wickhollow's chapel tower kept the Gloamwood's horrors at bay. Three nights ago the Sunstone was stolen from it, and now the wolves come right up to the fences. The thieves' tracks lead up the hill to the ruins of Greymantle Keep.";
  p.hooks = [
    "Elder Maren of Wickhollow will pay well for the Sunstone's return.",
    "Odo the miller's son Pip went up to the keep after the thieves and hasn't come back.",
    "The old dwarven silver mine under the keep was sealed sixty years ago, and something has opened it.",
  ];
  p.party = { min_level: 1, max_level: 3, min_size: 1, max_size: 6 };
  p.town.name = "Wickhollow";
  p.town.description =
    "Slate roofs and smoking chimneys on a hill above the Gloamwood. The chapel tower's great lantern stands dark, and every door in the village has a fresh iron bolt.";
  p.town.services = ["equipment", "temple healing", "treasure buyers"];

  // Items of the module's own: keys, the letter, the hammer, and the Sunstone itself.
  const item = (id: string, name: string, plural: string, cost = 0) => {
    const it = customCopy("items", doc, t.gear, name) as Record<string, unknown>;
    it.id = id;
    it.display_name = name.toLowerCase();
    it.display_name_plural = plural;
    it.cost_gp = cost;
    it.lot_size = 1;
    it.capacity_coins = null;
    it.params = {};
    return id;
  };
  const brassKey = item("brass-key", "Brass Key", "brass keys");
  const cultLetter = item("cult-letter", "Letter Sealed in Black Wax", "letters sealed in black wax");
  const silverKey = item("silver-key", "Silver Key", "silver keys");
  const hammer = item("ashbeard-hammer", "Ashbeard Hammer", "Ashbeard hammers");
  const boneKey = item("bone-key", "Bone Key", "bone keys");
  const sunstone = item("sunstone", "The Sunstone", "Sunstones");

  // The named foes, copied from the engine's own monsters.
  const foe = (template: Record<string, unknown>, name: string, singular: string, plural: string, xp: number, intro: string) => {
    const m = customCopy("monsters", doc, template, name) as Record<string, unknown>;
    m.display_name = singular;
    m.display_name_plural = plural;
    m.xp = xp;
    m.intro = intro;
    return m.id as string;
  };
  const grubnak = foe(t.goblin, "Grubnak", "Grubnak", "Grubnaks", 35, "A goblin chief in a dented helm too big for him, waving a cleaver.");
  const sable = foe(t.acolyte, "Mother Sable", "Mother Sable", "Mother Sables", 75, "A gaunt priestess in grey, a bone key on a cord at her throat.");
  const gorrash = foe(t.ogre, "Gorrash the Chained", "Gorrash the Chained", "Gorrashes", 350, "An ogre with iron shackles welded to both wrists, the broken chains swinging like flails.");

  const d: DungeonSpec = p.dungeons[0]!;
  d.id = D;
  d.name = "Greymantle Keep";
  d.description = "The ruined keep on Wickhollow's hill, the dwarven mine beneath it, and the temple the dwarves broke into.";
  p.town.travel_turns = { [D]: 1 };
  const l1 = d.levels[0]!;
  const l2 = addLevel(d);
  const l3 = addLevel(d);
  const bx = emptySidecar(p.name);
  bx.levels = { [`${D}:1`]: { wallset: "castle" }, [`${D}:2`]: { wallset: "cave" }, [`${D}:3`]: { wallset: "temple" } };
  const dress = (n: number) => bx.levels![`${D}:${n}`]!;

  // ---- Level 1: the cellars of Greymantle Keep, a goblin den ------------------------------------
  l1.name = "The Cellars of Greymantle Keep";
  l1.description = "Vaulted cellars under the ruined keep. Goblins have moved in, with their wolves.";
  l1.referee_notes =
    "The Rotfang goblins stole the Sunstone for the cult below, who paid them in silver. They keep a watch at the stair foot, wolves in the kennel, and the miller's boy Pip chained there. Rats own the flooded storeroom, fire beetles the old wine cellar, stirges the chapel loft. The lords' crypt behind the chapel has been sealed for a century.";
  draw(
    l1,
    [
      "........................",
      ".III...HHHH........LLLL.",
      ".III###HHHH........LLLL.",
      ".......HHHH.########....",
      "........#...#...........",
      ".GGG#####...##JJJ.......",
      ".GGG.#......#.JJJ.......",
      ".....#......#...........",
      ".....#......#........EEE",
      ".FFF.#......##KKKKK##EEE",
      ".FFF##......#........EEE",
      ".FFF.#......#...........",
      ".....#.BBBB.#.DDD.......",
      ".....##BBBB###DDD.......",
      ".CCC##..#.....DDD.......",
      ".CCC....#...............",
      "........AA..............",
      "........AA..............",
    ],
    {
      A: {
        id: "stair-foot",
        name: "Stair foot",
        description:
          "Worn steps come down from the keep's fallen hall into a low vault. Someone has painted crude grinning faces on the walls in red mud, and a string of tin cups hangs across the arch to the north.",
        notes: "The cups are the goblins' alarm: the watch post beyond is aware of the party.",
      },
      B: {
        id: "watch-post",
        name: "Goblin watch post",
        description:
          "A barricade of barrels and broken doors cuts the guardroom in half. Behind it, goblins squat around a drum used as a dice table. An iron winch with a long lever is bolted to the west wall, its chain running up into the ceiling.",
        notes: "The lever raises the portcullis on the well room, far to the north-east.",
        encounter: enc([["goblin", 4]], { aware: true, seen: true }),
        features: [cache("dice-pot", "A battered drum with dice and a pile of coins on its head.", { coins: { sp: 40, gp: 15 } })],
      },
      C: {
        id: "kennel",
        name: "Kennel",
        description: "The old stables, deep in gnawed bones and straw. Two wolves strain at their ropes beside their keeper, and in the back stall a boy sits chained to a ring in the wall.",
        notes: "Pip, the miller's son. Freeing him starts the way home for him.",
        encounter: enc([["normal_wolf", 2], ["goblin", 1]], { lair: true, seen: true }),
        features: [cache("handler-pouch", "The wolf-keeper's greasy pouch, hanging on a peg.", { coins: { gp: 8 } })],
      },
      D: {
        id: "warren",
        name: "Goblin warren",
        description: "The garrison's old barracks, now a goblin nest of filthy straw, stolen blankets and cooking smoke. A sack of plunder lies by the door.",
        notes: "Under the straw in the north-east corner, a pouch of garnets the goblins hid from their chief.",
        encounter: enc([["goblin", 6]], { lair: true, seen: true }),
        features: [
          cache("plunder-sack", "A lumpy sack of plunder.", { coins: { sp: 600, gp: 120 }, valuables: [gem("Polished agate", 50), gem("Polished agate", 50)] }),
          cache("straw-pouch", "A pouch tied shut with a bootlace, pushed deep under the straw.", { cell: [16, 12], valuables: [gem("Garnet", 100), gem("Garnet", 100), gem("Garnet", 100)], hidden: true, guarded: false }),
        ],
      },
      E: {
        id: "chief-hall",
        name: "Grubnak's hall",
        description: "The old steward's hall. A throne of stacked crates stands on a dais of shields, and a chest bound in iron sits behind it.",
        notes: "Grubnak keeps the cult's payment, the brass key to the armoury, and the cult's letter in his chest. The lock is fitted with a poisoned needle.",
        encounter: enc([[grubnak, 1, [12]], ["goblin", 2, [6, 6]]], { lair: true, seen: true }),
        features: [
          cache("grubnak-chest", "An iron-bound chest behind the crate throne.", {
            coins: { pp: 200, gp: 400 },
            valuables: [jewel("Silver goblet set with jet", 600, 20)],
            items: [brassKey, cultLetter],
            trap: trap("treasure", "open", { damage: "1d6", save: "death" }),
          }),
        ],
      },
      F: {
        id: "storeroom",
        name: "Flooded storeroom",
        description: "Black water to the knee, scummed with rotten grain. Barrels float against the far wall, and the water ripples with things swimming.",
        notes: "A strongbox lies on a sunken shelf at the north end; it has to be found.",
        encounter: enc([["giant_rat", 6]], { lair: true, seen: true }),
        features: [cache("sunken-strongbox", "A small strongbox, green with slime, on a sunken shelf.", { cell: [1, 9], coins: { gp: 300 }, valuables: [jewel("Gold bracelet", 400)], hidden: true, guarded: false })],
      },
      G: {
        id: "wine-cellar",
        name: "Collapsed wine cellar",
        description: "Half the vault has fallen in. Split casks lie everywhere, and three of them glow a dull red from inside, where the beetles nest.",
        notes: "Four bottles of the old lords' wine survive in an unbroken rack. The cellarer's cashbox is behind the rubble.",
        encounter: enc([["fire_beetle", 3]], { lair: true, seen: true }),
        features: [
          cache("wine-rack", "An unbroken rack of dusty bottles.", { valuables: [jewel("Bottle of Greymantle red", 75), jewel("Bottle of Greymantle red", 75), jewel("Bottle of Greymantle red", 75), jewel("Bottle of Greymantle red", 75)] }),
          cache("cashbox", "A tin cashbox wedged behind fallen stones.", { cell: [1, 5], coins: { gp: 250 }, hidden: true, guarded: false }),
        ],
      },
      H: {
        id: "chapel",
        name: "Ruined chapel",
        description:
          "A little chapel with a sun carved over its altar: Saint Orsa's sun, the same as on Wickhollow's lantern. Bell ropes hang from the dark loft, and something up there rustles. An offering box is set into the altar.",
        notes: "Stirges roost in the loft. The offering box is trapped with darts. A secret door in the west wall leads to the crypt.",
        encounter: enc([["stirge", 5]], { lair: true, seen: true }),
        features: [cache("offering-box", "An iron offering box set into the altar.", { coins: { gp: 120 }, valuables: [jewel("Silver censer", 300, 30)], trap: trap("treasure", "open", { damage: "1d4", volley: "1d4", save: "wands" }) })],
      },
      I: {
        id: "crypt",
        name: "Crypt of the Greymantles",
        description:
          "Two stone sarcophagi lie under a low vault, carved with a knight and a lady. Skeletons in rusted mail stand in the corners, and as your light touches them, their heads turn.",
        notes: "Lord Aldric and Lady Ysolde. Their guards still keep their tombs.",
        encounter: enc([["skeleton", 4]], { lair: true, seen: true }),
        features: [
          cache("aldric-tomb", "Lord Aldric's sarcophagus, carved with a knight holding a sun.", {
            valuables: [jewel("Lord Aldric's signet ring", 1500, 1, "Lord Aldric's signet ring"), jewel("Gold circlet of Greymantle", 2500, 10, "the gold circlet of Greymantle")],
            magic: ["potion_of_healing"],
          }),
          cache("ysolde-tomb", "Lady Ysolde's sarcophagus, carved with a lady holding a lantern.", {
            valuables: [jewel("Lady Ysolde's pearl necklace", 1800, 2, "Lady Ysolde's pearl necklace"), jewel("Silver hand mirror", 900, 10)],
          }),
        ],
      },
      J: {
        id: "armoury",
        name: "Armoury",
        description: "Racks of old weapons and a mannequin in chain mail. The garrison's payroll chest sits under the window slit, still sealed with the steward's wax.",
        notes: "Locked; Grubnak has the brass key. The payroll chest fires a spray of darts.",
        features: [
          cache("weapon-racks", "Racks of the garrison's weapons, some still sound.", { items: ["chainmail", "shield", "crossbow", "crossbow_bolts", "spear"], magic: ["dagger_plus_1"] }),
          cache("payroll-chest", "The garrison's payroll chest, sealed with red wax.", { coins: { gp: 900, sp: 1500 }, trap: trap("treasure", "open", { damage: "1d4", volley: "1d6", save: "wands" }) }),
        ],
      },
      K: {
        id: "gallery",
        name: "Long gallery",
        description: "A long, narrow gallery. The flagstones here are cracked and uneven, and some ring hollow underfoot.",
        notes: "A pit trap, 10 feet deep, in the middle of the gallery.",
        trap: trap("room", "enter", { fall: 10 }, { chance: 2 }),
      },
      L: {
        id: "well-room",
        name: "Well room",
        description:
          "A round well, wide enough for a cart, drops into the dark. Iron rungs lead down its side. Cold air breathes up from below, and with it a faint smell of smoke and wet dog.",
        notes: "A portcullis shuts the room off; the winch in the watch post raises it. The well goes down to the mine. Someone dropped a purse on a ledge inside the rim.",
        features: [cache("well-ledge", "A sodden purse on a ledge just inside the well's rim.", { cell: [22, 1], coins: { gp: 150 }, valuables: [gem("Aquamarine", 500)], hidden: true })],
      },
    },
    [
      [8, 16, "north", "open"],
      [8, 14, "north", "open"],
      [7, 13, "west", "open"],
      [4, 10, "west", "door", { stuck: true, look: "planks" }],
      [4, 14, "west", "door", { look: "braced" }],
      [10, 13, "east", "open"],
      [13, 13, "east", "door", { look: "planks" }],
      [4, 5, "west", "door", { look: "planks" }],
      [8, 4, "north", "door", { look: "double" }],
      [13, 9, "east", "open"],
      [18, 9, "east", "open"],
      [20, 9, "east", "door", { look: "studded" }],
      [13, 5, "east", "locked", { key: brassKey, look: "banded" }],
      [19, 3, "north", "locked", { look: "iron" }],
      [7, 2, "west", "secret"],
      [4, 2, "west", "door", { look: "iron" }],
    ],
    dress(1),
  );
  l1.entrance = [8, 17];
  l1.wandering = wandering("greymantle-1", 1, [
    ["Goblin patrol", "goblin", "1d4+1"],
    ["Goblin patrol", "goblin", "1d4+1"],
    ["Giant rats from the storeroom", "giant_rat", "1d6"],
    ["Fire beetle", "fire_beetle", "1d2"],
    ["Stirges from the chapel", "stirge", "1d4"],
    ["A loose wolf", "normal_wolf", "1d2"],
  ]);

  // ---- Level 2: the silver mine of Kel Durran ----------------------------------------------------
  l2.name = "The Silver Mine of Kel Durran";
  l2.description = "The dwarves' old silver mine under the keep. The cult's hired gnolls guard it now.";
  l2.referee_notes =
    "Gnolls hired by the cult camp by the well and keep their den near the cart hall. The cult raised the dead miners in the barracks. A giant black widow owns the web shaft, oil beetles the fungus grotto, a grey ooze the assay drain. Thrain Ashbeard, the last of the miners, hides in the shrine. The rune gate down to the temple opens to the word KELDUR, written in the foreman's ledger, and Thrain gives it for his hammer.";
  draw(
    l2,
    [
      "........................",
      ".AAA......KKK...........",
      ".AAA......KKK...........",
      "..#........#......EEEE..",
      "..#........#......EEEE..",
      ".BBBB#############EEEE..",
      ".BBBB....#..............",
      "..#....DDDDDDD..........",
      "..#....DDDDDDD####CCC...",
      ".HHH...#....#.....CCC...",
      ".HHH...#....#.....CCC...",
      ".HHH..FFF..III.....#....",
      "..#...FFF..III.....#....",
      "..#....#...........#....",
      ".JJJ...#..........LLL...",
      ".JJJ...#..........LLL...",
      ".....GGGGGG.............",
      "........................",
    ],
    {
      A: {
        id: "well-bottom",
        name: "Well bottom",
        description: "The rungs end in a shallow pool at the bottom of the well. Silver glints in the water, coins thrown down for luck long ago. A cut passage leads south, and firelight flickers at its end.",
        features: [cache("wishing-pool", "Old coins glinting in the pool.", { coins: { sp: 200 } })],
      },
      B: {
        id: "gnoll-camp",
        name: "Gnoll guard camp",
        description: "A camp across the passage: bedrolls, a cookfire of pit-props, bones. Gnolls sit around a dice game on an upturned drum, spears close at hand.",
        notes: "The cult's hirelings, watching the well.",
        encounter: enc([["gnoll", 4]], { aware: true, seen: true }),
        features: [cache("gnoll-drum", "An upturned drum with dice and coins on it.", { coins: { sp: 300, gp: 80 } })],
      },
      C: {
        id: "gnoll-den",
        name: "Gnoll den",
        description: "The gnolls' den, rank with musk. Hides cover the floor, and their leader lounges on a heap of them, gnawing a ham bone. Their loot is piled behind him.",
        encounter: enc([["gnoll", 1, [16]], ["gnoll", 3]], { lair: true, seen: true }),
        features: [
          cache("gnoll-hoard", "A heap of hides and loot behind the leader's bed.", {
            coins: { sp: 1000, gp: 500 },
            valuables: [jewel("Carved ivory tusk", 300, 50), jewel("Carved ivory tusk", 300, 50), jewel("Gold-chased drinking horn", 500, 20)],
          }),
        ],
      },
      D: {
        id: "cart-hall",
        name: "Cart hall",
        description: "A long hall where the ore was loaded. Rails run its length, and an ore cart still stands at the end, heaped with grey rock that sparkles in your light. The rails slope down toward the south passages.",
        notes: "A loose cart at the top of the slope can roll when the party enters.",
        trap: trap("room", "enter", { damage: "2d4", save: "wands", half: true }, { chance: 1 }),
        features: [cache("ore-cart", "An ore cart heaped with sparkling rock.", { valuables: [jewel("Cart-load of silver ore", 800, 200, "a cart-load of silver ore")] })],
      },
      E: {
        id: "fungus-grotto",
        name: "Fungus grotto",
        description: "A natural cave grown thick with pale mushrooms as tall as a man. The air is warm and wet, and something heavy clicks among the stalks.",
        notes: "Oil beetles graze here. A lump of amber with a beetle trapped inside lies in the mulch.",
        encounter: enc([["oil_beetle", 3]], { lair: true, seen: true }),
        features: [cache("amber", "Lumps of golden amber half-buried in the mulch.", { cell: [21, 3], valuables: [gem("Amber with a trapped beetle", 400), gem("Raw amber", 200), gem("Raw amber", 200)], hidden: true, guarded: false })],
      },
      F: {
        id: "web-shaft",
        name: "Web shaft",
        description: "A ventilation shaft rises into the dark, choked with grey webs as thick as rope. A body hangs in a cocoon halfway up, a sword hilt sticking out of the silk.",
        notes: "A giant black widow. The cocoon is Sir Kell, an adventurer who came for the mine last spring. He carries the silver key to the foreman's office.",
        encounter: enc([["black_widow", 1]], { lair: true, seen: true }),
        features: [
          cache("kell-cocoon", "A cocooned body, a sword hilt sticking out of the silk.", {
            coins: { gp: 250 },
            valuables: [gem("Sapphire", 1000), jewel("Elven brooch", 600, 1)],
            items: [silverKey],
            magic: ["sword_plus_1"],
          }),
        ],
      },
      G: {
        id: "collapsed-gallery",
        name: "Collapsed gallery",
        description: "A gallery where the roof came down. The floor tilts toward a crack, and a dead dwarf lies against the far wall, one hand still clutching something green.",
        notes: "The floor is rotten over an old chute. It can drop the party into the temple's midden, on level 3.",
        trap: trap("room", "enter", { damage: "1d6", save: "wands", to: { level: 3, at: [2, 17], facing: "north" } }, { party: true, chance: 2, from: [8, 16] }),
        features: [cache("dead-dwarf", "A dead dwarf against the far wall.", { cell: [10, 16], coins: { gp: 200 }, valuables: [gem("Uncut emerald, as big as a fist", 1500)] })],
      },
      H: {
        id: "barracks",
        name: "Miners' barracks",
        description: "Rows of stone bunks. The miners still lie in them, or did: as you enter, grey figures sit up stiffly, picks in their hands.",
        notes: "The cult raised the dead miners. Their savings are hidden under a loose bunk slab.",
        encounter: enc([["zombie", 6]], { lair: true, seen: true }),
        features: [cache("bunk-slab", "A loose slab under a bunk, and a cloth bundle beneath it.", { cell: [1, 11], coins: { gp: 400, sp: 800 }, hidden: true, guarded: false })],
      },
      I: {
        id: "foreman-office",
        name: "Foreman's office",
        description: "A neat little office cut in the rock: a desk, a ledger, an iron strongbox, and a mine map scratched into the wall.",
        notes: "Locked with the silver key. The ledger gives the rune gate's word. The strongbox has a needle trap.",
        features: [
          cache("foreman-strongbox", "An iron strongbox under the desk.", {
            coins: { gp: 600 },
            valuables: [jewel("Silver ingot", 500, 50), jewel("Silver ingot", 500, 50), jewel("Silver ingot", 500, 50), jewel("Silver ingot", 500, 50), jewel("Foreman's ruby ring", 1200, 1)],
            trap: trap("treasure", "open", { damage: "1d8", save: "death" }),
          }),
        ],
      },
      J: {
        id: "assay-room",
        name: "Assay room",
        description: "Workbenches, crucibles and a stone drain stinking of acid. Something grey and glistening lies over the drain, like a wet stone.",
        notes: "A grey ooze. Thrain's hammer lies on the bench where his father left it.",
        encounter: enc([["grey_ooze", 1]], { lair: true, seen: true }),
        features: [cache("assay-bench", "A workbench with crucibles, scales and a fine dwarven hammer.", { items: [hammer], valuables: [jewel("Gold dust in a crucible", 900, 20, "gold dust in a crucible"), jewel("Electrum assay scales", 300, 30)] })],
      },
      K: {
        id: "dwarf-shrine",
        name: "Dwarven shrine",
        description: "A small shrine to the dwarves' forge-father, with an anvil for an altar. A fire burns in it, and an old dwarf with a white beard sits beside it with an axe across his knees.",
        notes: "Thrain Ashbeard, the last of Kel Durran's miners.",
      },
      L: {
        id: "rune-gate",
        name: "Rune gate",
        description: "A stair cut deep into the rock, closed at the top by a door of black stone carved with dwarven runes. A copper bowl of offerings stands before it.",
        notes: "The gate opens to the word KELDUR. Below it, the stair goes down to the Hollow Temple.",
        features: [cache("offering-bowl", "A copper bowl of old offerings.", { coins: { gp: 300 }, valuables: [gem("Moonstone", 500)] })],
      },
    },
    [
      [2, 2, "south", "open"],
      [2, 4, "south", "open"],
      [4, 5, "east", "open"],
      [11, 3, "north", "door", { look: "arched" }],
      [9, 6, "south", "open"],
      [17, 5, "east", "open"],
      [13, 8, "east", "open"],
      [17, 8, "east", "door", { look: "planks" }],
      [19, 10, "south", "open"],
      [19, 13, "south", "locked", { look: "iron" }],
      [7, 8, "south", "open"],
      [7, 10, "south", "open"],
      [12, 8, "south", "open"],
      [12, 10, "south", "locked", { key: silverKey, look: "banded" }],
      [7, 12, "south", "open"],
      [7, 15, "south", "open"],
      [2, 6, "south", "open"],
      [2, 8, "south", "door", { look: "braced" }],
      [2, 11, "south", "open"],
      [2, 13, "south", "door", { look: "iron" }],
    ],
    dress(2),
  );
  l2.wandering = wandering("greymantle-2", 2, [
    ["Gnoll patrol", "gnoll", "1d3"],
    ["Gnoll patrol", "gnoll", "1d3"],
    ["Risen miners", "zombie", "1d2"],
    ["Oil beetles", "oil_beetle", "1d2"],
    ["Giant rats", "giant_rat", "2d4"],
    ["Fleeing goblins", "goblin", "1d4"],
  ]);

  // ---- Level 3: the Hollow Temple ----------------------------------------------------------------
  l3.name = "The Hollow Temple";
  l3.description = "An old temple of Saint Orsa that the dwarves broke into, now the cult of the Hollow King's.";
  l3.referee_notes =
    "The cult of the Hollow King wants the Sunstone dark. Mother Sable leads it, with acolytes in the dormitory and bugbears hired as muscle. The ogre Gorrash, chained in the sanctum by the cult, guards the Sunstone on the altar. A sun disc on the sanctum's north wall opens the treasury. The old shrine of Saint Orsa still heals those who pray there.";
  draw(
    l3,
    [
      "........................",
      ".JJJ......III.......KKK.",
      ".JJJ##....III.....##KKK.",
      ".....#.....#......#.....",
      ".....#..HHHHHHHH..#.....",
      ".FFF.#..HHHHHHHH..#.....",
      ".FFF##..HHHHHHHH..#.GGG.",
      ".FFF.#..HHHHHHHH..##GGG.",
      ".....#.....#......#.GGG.",
      ".....#.....#......#.....",
      ".CCC.#..BBBBBBBB..#.....",
      ".CCC####BBBBBBBB###.....",
      ".CCC.#..BBBBBBBB..#.....",
      ".....#....#.......#.....",
      ".....#....#.......#.DDD.",
      ".....#....AA......##DDD.",
      ".EEE.#....AA........DDD.",
      ".EEE##..................",
      ".EEE....................",
      "........................",
    ],
    {
      A: {
        id: "temple-landing",
        name: "Temple stair",
        description: "The dwarves' stair breaks through a finely dressed wall into older work: a temple, its stones carved with suns, every one of them chiselled blind.",
      },
      B: {
        id: "pillar-hall",
        name: "Hall of pillars",
        description: "A long hall of pillars carved like the ribs of some huge beast. A great iron blade hangs from the ceiling between them, and the floor is scored with its passing.",
        notes: "The pendulum blade swings when anyone crosses the hall. It resets.",
        trap: trap("room", "enter", { damage: "1d8", save: "wands" }, { chance: 2, resets: true }),
      },
      C: {
        id: "dormitory",
        name: "Cult dormitory",
        description: "Rows of hard cots under grey hangings. Cultists in grey robes look up from their prayers, and their leader, a pale man with ink-black fingers, begins to chant.",
        encounter: enc([["acolyte", 5], ["medium", 1]], { lair: true, seen: true }),
        features: [cache("offering-coffer", "A coffer of the cult's offerings.", { coins: { gp: 800 }, valuables: [jewel("Votive gold rings", 600, 5, "a handful of votive gold rings"), jewel("Silver sun pendant, defaced", 600, 5)] })],
      },
      D: {
        id: "bugbear-barracks",
        name: "Bugbear barracks",
        description: "Furs, bones, a keg of stolen ale. Three hulking bugbears, the cult's hired muscle, lounge among the mess, and they move very quietly for their size.",
        encounter: enc([["bugbear", 3]], { lair: true, seen: true }),
        features: [cache("bugbear-hoard", "A heap of furs, coins and a gold torc.", { coins: { sp: 2000, gp: 1000 }, valuables: [jewel("Gold torc", 1500, 30)] })],
      },
      E: {
        id: "midden",
        name: "Midden",
        description: "The cult's refuse pit: bones, rags and rot to the ankle. Something long and many-legged lifts its head from the heap, feelers twitching.",
        notes: "A carcass crawler feeds here. The chute from the mine above lands here.",
        encounter: enc([["carcass_crawler", 1]], { lair: true, seen: true }),
        features: [cache("midden-bones", "Bony fingers in the rubbish, still wearing rings.", { valuables: [jewel("Gold ring", 400, 1), jewel("Gold ring", 400, 1), jewel("Gold ring", 400, 1), jewel("Jade idol", 800, 10)] })],
      },
      F: {
        id: "sable-chamber",
        name: "Mother Sable's chamber",
        description: "A cell hung with black cloth. A writing desk, a narrow bed, and a locked chest. The priestess turns from the desk with a knife in her hand, a bone key at her throat.",
        notes: "Mother Sable carries the bone key to the sanctum; it's in her chest with her diary.",
        encounter: enc([[sable, 1, [14]], ["acolyte", 2]], { lair: true, seen: true }),
        features: [
          cache("sable-chest", "A black-lacquered chest at the foot of the bed.", {
            coins: { gp: 1500 },
            valuables: [jewel("Onyx diadem", 2500, 10), gem("Black pearl", 1000)],
            items: [boneKey],
            magic: ["potion_of_healing"],
            trap: trap("treasure", "open", { damage: "1d6", save: "death" }),
          }),
        ],
      },
      G: {
        id: "false-sanctum",
        name: "False sanctum",
        description: "A small sanctum with an altar heaped with gilded plates. Incense burners stand in the corners, cold. The air tastes bitter.",
        notes: "A decoy. Choking fumes pour from the burners when the party enters.",
        trap: trap("room", "enter", { damage: "2d6", save: "breath", half: true }, { party: true, chance: 3 }),
        features: [cache("gilded-plates", "Gilded offering plates heaped on the altar.", { valuables: [jewel("Gilded offering plate", 250, 20), jewel("Gilded offering plate", 250, 20), jewel("Gilded offering plate", 250, 20), jewel("Gilded offering plate", 250, 20)] })],
      },
      H: {
        id: "sanctum",
        name: "Sanctum of the Hollow King",
        description:
          "A high, dark sanctum. On the altar, under a cage of black iron, a stone the size of a fist glows like a coal: the Sunstone. Before it crouches an ogre with broken chains hanging from his wrists, and the iron rings that held him are torn out of the floor.",
        notes: "Gorrash guards the Sunstone and the cult's hoard, with two skeletons the cult set at his side. His bellowing carries through the doors, so the party can't be surprised here. A sun disc on the north wall opens the secret door to the treasury.",
        encounter: enc([[gorrash, 1, [32]], ["skeleton", 2]], { lair: true, stance: "attacks", fixed: true, aware: true, seen: true }),
        features: [
          cache("sunstone-altar", "The altar, and the glowing stone under its iron cage.", {
            items: [sunstone],
            coins: { gp: 2000 },
            valuables: [jewel("Golden sunburst reliquary", 3000, 30), jewel("Iron crown set with garnets", 2500, 30, "the Hollow King's iron crown")],
          }),
        ],
      },
      I: {
        id: "treasury",
        name: "Treasury",
        description: "A small vault behind the sanctum, its shelves lined with the cult's gathered wealth.",
        features: [
          cache("cult-treasury", "Shelves of chests and bundles.", {
            coins: { pp: 500 },
            valuables: [gem("Star ruby", 1500), gem("Star ruby", 1500)],
            magic: ["ring_of_protection", "potion_of_healing", "potion_of_healing"],
          }),
        ],
      },
      J: {
        id: "ossuary",
        name: "Ossuary",
        description: "Skulls stacked to the ceiling in neat walls. Skeletons step out of the stacks as you come in, the temple's dead turned to its guards.",
        notes: "A niche behind the skulls holds the relic of Saint Orsa.",
        encounter: enc([["skeleton", 6]], { lair: true, seen: true }),
        features: [cache("orsa-niche", "A niche behind the stacked skulls, with a little silver box.", { cell: [1, 1], valuables: [jewel("Reliquary of Saint Orsa", 1000, 5, "the reliquary of Saint Orsa")], magic: ["scroll_of_protection_from_undead"], hidden: true, guarded: false })],
      },
      K: {
        id: "orsa-shrine",
        name: "Shrine of Saint Orsa",
        description: "A tiny shrine the cult never found, its sun carving still whole. A clay lamp on the altar burns with a flame that gives off no smoke.",
      },
    },
    [
      [10, 15, "north", "open"],
      [10, 13, "north", "open"],
      [11, 10, "north", "open"],
      [11, 8, "north", "locked", { key: boneKey, look: "double" }],
      [11, 4, "north", "secret"],
      [11, 3, "north", "open"],
      [8, 11, "west", "open"],
      [15, 11, "east", "open"],
      [4, 2, "west", "door", { look: "iron" }],
      [4, 6, "west", "door", { look: "studded" }],
      [4, 11, "west", "door", { look: "planks" }],
      [4, 17, "west", "door", { look: "planks" }],
      [19, 2, "east", "door", { look: "arched" }],
      [19, 7, "east", "door", { look: "arched" }],
      [19, 15, "east", "door", { look: "braced" }],
    ],
    dress(3),
  );
  l3.wandering = wandering("greymantle-3", 3, [
    ["Cultists", "acolyte", "1d4"],
    ["Cultists", "acolyte", "1d4"],
    ["Temple dead", "skeleton", "1d6"],
    ["A bugbear on watch", "bugbear", "1d2"],
    ["Risen miners", "zombie", "1d3"],
    ["Giant rats from the midden", "giant_rat", "2d4"],
  ]);

  // The ways down: the well's rungs, and the dwarves' stair.
  addStairs(d, 1, 20, 1, 2, 1, 1);
  addStairs(d, 2, 20, 15, 3, 11, 16);

  // Fixtures: the winch lever, the chapel alcove, the sun disc, chains in the sanctum.
  dress(1).fixtures = { "7,12:west": "lever", "9,1:north": "alcove" };
  dress(2).fixtures = { "19,14:north": "plaque" };
  dress(3).fixtures = { "11,4:north": "button", "8,5:west": "chains", "15,5:east": "chains" };
  dress(1).walls = { [edgeKey(1, 9, "north")]: "stained", [edgeKey(2, 5, "north")]: "crumbling" };

  // ---- osrlib's triggers and quests --------------------------------------------------------------
  const triggers: TriggerSpec[] = [
    {
      id: "letter-found",
      name: "The cult's letter",
      when: { pattern_type: "item_acquired", item_id: cultLetter },
      conditions: [],
      repeatable: false,
      chance_in_six: null,
      consequences: [{ command_type: "set_flag", source: null, key: "letter.found", value: true }],
      narrative: narrative({
        journal:
          "The letter in Grubnak's chest, in a neat hand: 'Rotfang. The stone is to come below at once, to the Hollow King's house under the dwarf-mine. The gnolls will let you pass. The silver is your payment; do not spend it in Wickhollow. — S.'",
      }),
    },
    {
      id: "hammer-found",
      name: "Thrain's hammer",
      when: { pattern_type: "item_acquired", item_id: hammer },
      conditions: [],
      repeatable: false,
      chance_in_six: null,
      consequences: [{ command_type: "set_flag", source: null, key: "hammer.found", value: true }],
      narrative: narrative({ journal: "A fine dwarven hammer, its head stamped with a bearded face: the mark of the Ashbeards." }),
    },
    {
      id: "sunstone-taken",
      name: "The Sunstone",
      when: { pattern_type: "item_acquired", item_id: sunstone },
      conditions: [],
      repeatable: false,
      chance_in_six: null,
      consequences: [{ command_type: "set_flag", source: null, key: "sunstone.taken", value: true }],
      narrative: narrative({ journal: "The Sunstone is warm in the hand, and the dark seems to step back from it." }),
    },
  ];
  p.triggers.push(...triggers);
  const quests: QuestSpec[] = [
    {
      id: "trail",
      name: "On the Thieves' Trail",
      activation: { pattern: { pattern_type: "flag_set", key: "quest.sunstone", value: true }, conditions: [] },
      objectives: [
        { id: "den", name: "Find the thieves' den under Greymantle Keep", when: { pattern: { pattern_type: "area_entered", dungeon_id: D, level_number: 1, area_id: "chief-hall" }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
        { id: "letter", name: "Learn who paid the goblins", when: { pattern: { pattern_type: "item_acquired", item_id: cultLetter }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
        { id: "temple", name: "Find the way into the Hollow King's house", when: { pattern: { pattern_type: "area_entered", dungeon_id: D, level_number: 3, area_id: "temple-landing" }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 150 }],
      completion: "all",
      concludes_adventure: false,
      narrative: narrative({ offer: "Follow the thieves to whoever sent them.", completion: "The trail ends at the Hollow King's door." }),
    },
    {
      id: "sunstone",
      name: "The Stolen Sunstone",
      activation: { pattern: { pattern_type: "flag_set", key: "quest.sunstone", value: true }, conditions: [] },
      objectives: [
        { id: "take", name: "Take back the Sunstone", when: { pattern: { pattern_type: "item_acquired", item_id: sunstone }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
        {
          id: "home",
          name: "Bring the Sunstone home to Wickhollow",
          when: { pattern: { pattern_type: "town_entered" }, conditions: [{ condition_type: "has_item", item_id: sunstone, consumes: false, negate: false }] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 500 }],
      completion: "all",
      concludes_adventure: true,
      narrative: narrative({
        offer: "Elder Maren asked us to bring the Sunstone back to Wickhollow.",
        completion: "The Sunstone goes back into the lantern, and light pours down the hill into the Gloamwood. Wickhollow rings every bell it has.",
        speaker: "Elder Maren",
      }),
    },
    {
      id: "pip",
      name: "The Miller's Boy",
      activation: { pattern: { pattern_type: "flag_set", key: "pip.sought", value: true }, conditions: [] },
      objectives: [
        { id: "free", name: "Find Pip and free him", when: { pattern: { pattern_type: "flag_set", key: "pip.freed", value: true }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
        { id: "home", name: "Bring Pip home to the mill", when: { pattern: { pattern_type: "flag_set", key: "pip.home", value: true }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 100 }],
      completion: "all",
      concludes_adventure: false,
      narrative: narrative({ offer: "Odo the miller's son Pip went after the thieves.", completion: "Odo hugs his son until the boy squeaks.", speaker: "Odo" }),
    },
    {
      id: "hammer",
      name: "The Ashbeard Hammer",
      activation: { pattern: { pattern_type: "flag_set", key: "thrain.asked", value: true }, conditions: [] },
      objectives: [
        { id: "find", name: "Find the Ashbeard hammer in the assay room", when: { pattern: { pattern_type: "item_acquired", item_id: hammer }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
        { id: "give", name: "Show the hammer to Thrain", when: { pattern: { pattern_type: "flag_set", key: "hammer.returned", value: true }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 150 }],
      completion: "all",
      concludes_adventure: false,
      narrative: narrative({ offer: "Thrain Ashbeard wants his father's hammer back from the assay room.", completion: "Thrain holds the hammer to his chest for a long time, then presses it back into your hands.", speaker: "Thrain Ashbeard" }),
    },
  ];
  p.quests.push(...quests);

  // ---- The sidecar: people, events, rumours ------------------------------------------------------
  // The showcase fights its battles on the grid (TACTICAL-PLAN.md).
  bx.ruleset = { combat_mode: "tactical", tactical_side_turns: "combatants" };
  // Every room has a set piece (module/setpiece.ts), furnished for what it's for: its battlefield when
  // there's a fight there, and its things in the 3D view, where the large ones close their cells. Each
  // is the room's own squares inside a border of rock, with its doors where the map has them; every
  // keyed encounter has the party aware of it, so its set piece is always laid out.
  // Gorrash's fight is on a hand-made battlefield (module/setpiece.ts), not one built from the map:
  // the caged altar in its apse between two braziers, the ogre's torn chains before it, three pairs of
  // pillars and two statues of the Hollow King down the nave, and the way back out to the south.
  bx.set_pieces = {
    [`${D}:1:stair-foot`]: {
      notes: "The low vault at the stair's foot, its floor littered with the goblins' leavings.",
      rows: [
        "#>>###",
        "#..,.#",
        "#.M..#",
        "#...%#",
        "#@.,.#",
        "######",
      ],
    },
    [`${D}:1:watch-post`]: {
      notes: "The barricade across the guardroom: broken doors laid flat, low enough to climb, and barrels stacked at its east end. The goblins squat behind it round their drum; the winch's chain hangs by the west wall.",
      rows: [
        "##########",
        "#~.M.O...#",
        "#,,,,,,OO#",
        ">........>",
        ">..@.....>",
        "###>>#####",
      ],
    },
    [`${D}:1:kennel`]: {
      notes: "Straw, ropes and gnawed bones; a water barrel in the back corner. The wolves come at the door, and Pip is chained in the back stall.",
      rows: [
        "########",
        "#O;;.;@>",
        "#;%..;.>",
        "#~;M.;%#",
        "#;~;;.;#",
        "########",
      ],
    },
    [`${D}:1:warren`]: {
      notes: "A goblin nest of straw and stolen blankets, the plunder sack by the door and a smoky cookfire on the east wall.",
      rows: [
        "########",
        "#X;=;;;#",
        "#;=;=;;#",
        ">@...HH#",
        ">..M.HH#",
        "#;=;=;%#",
        "#=;;=;;#",
        "########",
      ],
    },
    [`${D}:1:chief-hall`]: {
      notes: "Grubnak's throne of stacked crates against the east wall, braziers burning in the west corners by the door.",
      rows: [
        "########",
        "#B.....#",
        "#..%...#",
        ">@...MX#",
        ">....,X#",
        "#..,...#",
        "#B....%#",
        "########",
      ],
    },
    [`${D}:1:storeroom`]: {
      notes: "Barrels floating against the west wall and a heap of rotten grain sacks; the strongbox's shelf is under the water in the north-west corner.",
      rows: [
        "########",
        "#,.%...#",
        "#......#",
        "#O..M..>",
        "#O....@>",
        "#OO....#",
        "#O.X,..#",
        "########",
      ],
    },
    [`${D}:1:wine-cellar`]: {
      notes: "Rubble where the vault fell in, split casks along the west wall, and the unbroken wine rack beside them.",
      rows: [
        "########",
        "#,,,..@>",
        "#,.,M..>",
        "#OOTT..#",
        "#O,TT,,#",
        "########",
      ],
    },
    [`${D}:1:chapel`]: {
      notes: "Saint Orsa's altar against the north wall, bell ropes hanging, and two broken pews, one by the south-west wall. The stirges drop from the loft over the middle of the room.",
      rows: [
        "##########",
        "#..AA.~..#",
        "#..AA....#",
        "#.~...M..#",
        "#....TT..#",
        "#...,...%#",
        "#TT@.....#",
        "###>>#####",
      ],
    },
    [`${D}:1:crypt`]: {
      notes: "The two sarcophagi side by side at the west end, Lord Aldric's and Lady Ysolde's; bones in the corners where the guards stood.",
      rows: [
        "########",
        "#.A.A.%#",
        "#.A.A..#",
        "#%..M.@>",
        "#..,...>",
        "########",
      ],
    },
    [`${D}:1:armoury`]: {
      notes: "Weapon racks in the south-west corner, the mannequin in its chain mail in the north-east corner, and the payroll chest beside it.",
      rows: [
        "########",
        ">@....S#",
        ">......#",
        "#TT...X#",
        "#TT.M.X#",
        "########",
      ],
    },
    [`${D}:1:gallery`]: {
      notes: "A long, narrow gallery of cracked flagstones.",
      rows: [
        "############",
        ">@.,..,....>",
        ">..,.,.M.,.>",
        "############",
      ],
    },
    [`${D}:1:well-room`]: {
      notes: "The winch chains hanging over the well's rim, and loose stones on the floor.",
      rows: [
        "##########",
        "#..~~....#",
        "#..~~..,.#",
        "#.M....%.#",
        "#@.......#",
        "#>>#######",
      ],
    },
    [`${D}:2:well-bottom`]: {
      notes: "The pool at the foot of the rungs, and the passage south toward the gnolls' fire.",
      rows: [
        "########",
        "#..,...#",
        "#.....%#",
        "#,.M...#",
        "#..@..,#",
        "###>>###",
      ],
    },
    [`${D}:2:gnoll-camp`]: {
      notes: "The gnolls' camp: a cookfire of pit-props, their dice drum by the well passage, bedrolls and bones. The party comes down from the well.",
      rows: [
        "###>>#####",
        "#O.@...%.>",
        "#..,..M..>",
        "#==..HH==#",
        "#=%..HH.=#",
        "###>>#####",
      ],
    },
    [`${D}:2:gnoll-den`]: {
      notes: "Hides heaped over the floor, the loot piled in the north-east corner behind the leader's bed.",
      rows: [
        "########",
        ">@==.XX#",
        ">=%==.X#",
        "#==.M==#",
        "#=.=%.=#",
        "#%=..=.#",
        "#=.=..=#",
        "###>>###",
      ],
    },
    [`${D}:2:cart-hall`]: {
      notes: "The long loading hall: timber props standing out from its walls, spilled ore, and the ore cart standing at the east end.",
      rows: [
        "#####>>#########",
        "#..P.........XX#",
        "#............XX#",
        "#@.,...M...,...>",
        "#........P.....>",
        "#>>########>>###",
      ],
    },
    [`${D}:2:fungus-grotto`]: {
      notes: "Giant mushrooms as tall as a man among the mulch; the oil beetles graze in the middle.",
      rows: [
        "##########",
        "#.F..F.;.#",
        "#..;....,#",
        "#....F...#",
        "#..M.....#",
        ">@....,..#",
        ">..;...;.#",
        "##########",
      ],
    },
    [`${D}:2:web-shaft`]: {
      notes: "Grey webs across the whole floor of the shaft, and the bones of the spider's meals.",
      rows: [
        "###>>###",
        "#**@.**#",
        "#*.*..*#",
        "#.*M.*%#",
        "#*.*.**#",
        "###>>###",
      ],
    },
    [`${D}:2:collapsed-gallery`]: {
      notes: "Fallen roof everywhere and the floor tilting toward the crack; the dead dwarf lies at the east end.",
      rows: [
        "#####>>#######",
        "#,,..@.,,..,%#",
        "#,,,....M..,.#",
        "##############",
      ],
    },
    [`${D}:2:barracks`]: {
      notes: "Stone bunks along both walls, and the dead miners rising from them.",
      rows: [
        "###>>###",
        "#A.@..A#",
        "#A....A#",
        "#A....A#",
        "#A.M..A#",
        "#......#",
        "#.%..,.#",
        "###>>###",
      ],
    },
    [`${D}:2:foreman-office`]: {
      notes: "The desk and the strongbox under it in the south-west corner, a crate of ledgers in the north-east.",
      rows: [
        "###>>###",
        "#..@..X#",
        "#......#",
        "#TT..M.#",
        "#TX....#",
        "########",
      ],
    },
    [`${D}:2:assay-room`]: {
      notes: "Workbenches along the west wall, the assay furnace in the north-east corner, and the acid drain where the ooze lies.",
      rows: [
        "###>>###",
        "#TT@.HH#",
        "#....HH#",
        "#..,M..#",
        "#TT.,..#",
        "########",
      ],
    },
    [`${D}:2:dwarf-shrine`]: {
      notes: "The anvil-altar with its fire beside it, between statues of the forge-father.",
      rows: [
        "########",
        "#S.BN.S#",
        "#......#",
        "#.M..,.#",
        "#..@...#",
        "###>>###",
      ],
    },
    [`${D}:2:rune-gate`]: {
      notes: "Dwarven guardian statues flank the black rune gate at the top of the stair.",
      rows: [
        "###>>###",
        "#S.@..S#",
        "#......#",
        "#.M,...#",
        "#%.....#",
        "########",
      ],
    },
    [`${D}:3:temple-landing`]: {
      notes: "Broken wall where the dwarves' stair breaks in, and a blinded statue of the saint.",
      rows: [
        "#>>###",
        "#@..S#",
        "#.,..#",
        "#..M.#",
        "#,.,.#",
        "######",
      ],
    },
    [`${D}:3:pillar-hall`]: {
      notes: "Two rows of rib-carved pillars, and the floor scored where the blade swings.",
      rows: [
        "#######>>#########",
        "#................#",
        "#..P.........P...#",
        ">@.....,..,......>",
        ">.....,..M,......>",
        "#..P.....P...P...#",
        "#................#",
        "#####>>###########",
      ],
    },
    [`${D}:3:dormitory`]: {
      notes: "Rows of cots, and the offering coffer in the north-west corner.",
      rows: [
        "########",
        "#X=.=.=#",
        "#==.=.=#",
        "#.....@>",
        "#..M...>",
        "#=.=.=.#",
        "#=.=.=.#",
        "########",
      ],
    },
    [`${D}:3:bugbear-barracks`]: {
      notes: "Furs and bones, the keg of stolen ale in the north-east corner, and the hoard heaped in the south-east.",
      rows: [
        "########",
        "#==%..O#",
        "#=...=O#",
        ">@....=#",
        ">...M==#",
        "#%=...X#",
        "#==%.XX#",
        "########",
      ],
    },
    [`${D}:3:midden`]: {
      notes: "Bones, rags and rot over the whole floor.",
      rows: [
        "########",
        "#%,%,;%#",
        "#,%;%,%#",
        "#%,.,%@>",
        "#,%M%,.>",
        "#%;,%;%#",
        "#,%,;%,#",
        "########",
      ],
    },
    [`${D}:3:sable-chamber`]: {
      notes: "Mother Sable's writing desk in the north-west corner, her narrow bed in the south-west with the locked chest at its foot.",
      rows: [
        "########",
        "#TT....#",
        "#......#",
        "#..M..@>",
        "#......>",
        "#==X...#",
        "#==....#",
        "########",
      ],
    },
    [`${D}:3:false-sanctum`]: {
      notes: "The altar heaped with gilded plates against the east wall.",
      rows: [
        "########",
        "#%.....#",
        "#......#",
        ">@...AA#",
        ">..M.AA#",
        "#......#",
        "#.,...%#",
        "########",
      ],
    },
    [`${D}:3:treasury`]: {
      notes: "Chests and casks stacked along the walls.",
      rows: [
        "########",
        "#XX..XX#",
        "#X....X#",
        "#O.M..O#",
        "#O.@..O#",
        "###>>###",
      ],
    },
    [`${D}:3:ossuary`]: {
      notes: "Skulls and bones stacked along every wall.",
      rows: [
        "########",
        "#%%%%%%#",
        "#%....%#",
        "#%.M..@>",
        "#%%%%%%>",
        "########",
      ],
    },
    [`${D}:3:orsa-shrine`]: {
      notes: "Saint Orsa's altar against the east wall, its lamp still burning.",
      rows: [
        "########",
        "#....AA#",
        "#....AA#",
        ">@M....#",
        ">......#",
        "########",
      ],
    },
    [`${D}:3:sanctum`]: {
      notes: "Gorrash the Chained before the Sunstone's altar. The party comes in by the south door; the pillars give cover from his reach.",
      rows: [
        "####################",
        "#######..AA..#######",
        "#####B...AA...B#####",
        "###......~~......###",
        "##..P....M,....P..##",
        "##.....~......%...##",
        "##..P..........P..##",
        "##......,.........##",
        "##..P..........P..##",
        "##...%............##",
        "##..S..........S..##",
        "###..............###",
        "########.@..########",
        "########>>>>########",
      ],
    },
  };
  bx.title = { subtitle: "A three-level adventure for characters of levels 1 to 3", credits: "Written for BX as its showcase module.", icon: "sunstone" };
  bx.start_text =
    "Wickhollow, on a grey morning. For a hundred years the great lantern on the chapel tower burned every night. Three nights ago thieves climbed the tower and took the Sunstone from it, and the lantern has stood dark since. Now the wolves come right up to the fences. Elder Maren is looking for anyone brave enough to go up to Greymantle Keep.";
  bx.npcs = {
    maren: { name: "Elder Maren", portrait: { preset: "lady", hair: "#c8c8c8", garb: "#5a4a7a" } },
    tobin: { name: "Brother Tobin", portrait: { preset: "priest" } },
    odo: { name: "Odo the miller", portrait: { preset: "farmer" } },
    pip: { name: "Pip", portrait: { preset: "prisoner" } },
    thrain: { name: "Thrain Ashbeard", portrait: { preset: "dwarf_smith", hair: "#e8e8e0" } },
    sable: { name: "Mother Sable", portrait: { preset: "cult_leader" } },
  };
  bx.rumours = [
    { text: "Goblins were seen carrying something glowing up to Greymantle Keep the night the lantern went dark." },
    { text: "There's a winch in the keep's cellars that lifts the old portcullis. My grandad worked it as a boy.", flag: { key: "rumour.winch", value: true } },
    { text: "The dwarves of Kel Durran sealed their mine with a word, not a key." },
    { text: "Old Lord Aldric was buried with his treasure, somewhere behind the keep's chapel.", flag: { key: "rumour.crypt", value: true } },
    { text: "The Hollow King was a real king once. If you meet him, you're already dead." },
    { text: "Wolves won't go near the keep. Something down there frightens them." },
  ];
  bx.art = {
    monsters: { [grubnak]: "goblin", [sable]: "acolyte", [gorrash]: "ogre" },
    areas: {
      [`${D}:1:chapel`]: "monster:stirge",
      [`${D}:3:sanctum`]: `monster:${gorrash}`,
      [`${D}:2:dwarf-shrine`]: "monster:dwarf_monster",
    },
  };

  const events: BxEvent[] = [
    // Wickhollow.
    {
      id: "maren",
      name: "Elder Maren",
      trigger: { on: "action", label: "Speak with Elder Maren", where: "town" },
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [isSet("quest.sunstone")],
          then: [
            {
              do: "if",
              when: [isSet("sunstone.taken")],
              then: [say("maren", "You have it! I can feel it from here, like sun on my face. Come, come up to the tower.")],
              else: [say("maren", "Greymantle Keep, on the hill. The goblins went in by the old stair. Saint Orsa keep you.")],
            },
          ],
          else: [
            say("maren", "The Sunstone has hung in that lantern since my grandmother's day. Without it the Gloamwood creeps closer every night. Last night a wolf took a goat from inside the fence."),
            {
              do: "ask",
              npc: "maren",
              text: "The thieves went up to the old keep. Will you bring the stone back?",
              choices: [
                {
                  label: "We'll bring it back.",
                  steps: [flag("quest.sunstone"), journal("Elder Maren asked us to bring the Sunstone back from Greymantle Keep.", "maren"), say("maren", "Bless you. The village will pay what it can, and what you find up there is yours.")],
                },
                { label: "Who would steal it?", steps: [say("maren", "Goblins, the watchman says. But goblins don't climb towers for a stone they can't sell. Someone sent them.")] },
                { label: "Not yet.", steps: [say("maren", "Don't wait long. The nights are getting longer.")] },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "tobin",
      name: "Brother Tobin",
      trigger: { on: "action", label: "Visit Brother Tobin at the chapel", where: "town" },
      repeatable: true,
      steps: [
        say("tobin", "Saint Orsa carried the Sunstone out of the old kingdom when the Hollow King fell. He wasn't hollow then. He was a king who wanted to live forever, and the dark gave him that, after a fashion."),
        {
          do: "if",
          when: [notSet("tobin.gift")],
          then: [say("tobin", "Take this. Holy water, blessed at Orsa's altar. Something tells me you'll need it."), grantItem("holy_water", 2), flag("tobin.gift")],
          else: [say("tobin", "If you find any of the saint's old shrines below, pray there. She still listens.")],
        },
      ],
    },
    {
      id: "odo",
      name: "Odo the miller",
      trigger: { on: "action", label: "Visit the mill", where: "town" },
      conditions: [notSet("pip.home")],
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [isSet("pip.freed")],
          then: [say("odo", "Pip's home? Is he— I'll go and see!")],
          else: [
            say("odo", "My boy Pip went after the thieves with a sling and his grandad's knife. Three days ago. If you go up to the keep…"),
            { do: "ask", npc: "odo", text: "Will you look for him?", choices: [{ label: "We'll find him.", steps: [flag("pip.sought"), journal("Odo the miller's son Pip went up to the keep and hasn't come back.", "odo")] }, { label: "We'll keep an eye out.", steps: [] }] },
          ],
        },
      ],
    },
    {
      id: "pip-home",
      name: "Pip comes home",
      trigger: { on: "town" },
      conditions: [isSet("pip.freed"), notSet("pip.home")],
      repeatable: true,
      steps: [
        flag("pip.sought"),
        text("Pip runs ahead of you down the lane, and the mill door flies open.", "Home"),
        say("odo", "Pip! Oh, you little fool. You wonderful little fool. Friends, I haven't much, but take this, and you'll never pay for flour in Wickhollow again."),
        referee({ command_type: "grant_coins", source: null, character_id: "@first", coins: coins({ gp: 50 }), coins_dice: null }),
        flag("pip.home"),
      ],
    },

    // Level 1.
    { id: "l1-arrive", name: "The cellars", trigger: { on: "area", ...area(1, "stair-foot") }, steps: [text("The steps are slick and the air smells of goblin: smoke, wet fur and old meat. Ahead, a string of tin cups hangs across an arch. Someone wanted to know when visitors came.", "Greymantle Keep")] },
    {
      id: "winch",
      name: "The winch",
      trigger: { on: "action", label: "Pull the winch lever", where: { dungeon: D, level: 1, wall: "7,12:west" } },
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [{ flag: switchFlag(D, 1, "7,12:west"), equals: true }],
          then: [flag(switchFlag(D, 1, "7,12:west"), false), referee(doorState(1, 19, 3, "north", false)), text("The lever swings back. Far off to the north-east, iron crashes down.")],
          else: [flag(switchFlag(D, 1, "7,12:west"), true), referee(doorState(1, 19, 3, "north", true)), text("You heave on the lever, and the chain clanks up into the ceiling. Somewhere to the north-east, a portcullis grinds open.")],
        },
      ],
    },
    {
      id: "pip",
      name: "Pip in the kennel",
      trigger: { on: "area", ...area(1, "kennel") },
      conditions: [notSet("pip.freed")],
      repeatable: true,
      steps: [
        say("pip", "You're not goblins! Please, they're going to feed me to the wolves. They said so. Every night they say so."),
        {
          do: "ask",
          npc: "pip",
          text: "The chain runs to a ring in the wall, with a simple pin. Free him?",
          choices: [
            { label: "Free him.", steps: [flag("pip.freed"), journal("We freed Pip from the goblins' kennel. He'll make his own way home to the mill.", "pip"), say("pip", "The goblins took a shining stone up from the village! Their chief has it… no, had it. Grey people came for it. They went down the well.")] },
            { label: "Not yet.", steps: [say("pip", "Don't leave me! …You'll come back?")] },
          ],
        },
      ],
    },
    { id: "chief-hall", name: "Grubnak's hall", trigger: { on: "area", ...area(1, "chief-hall") }, steps: [text("Grubnak's hall is a squalid ruin, but someone has scratched a careful picture on the wall behind the throne: a sun with an X through it, and an arrow pointing down.")] },
    {
      id: "chapel-alcove",
      name: "The chapel alcove",
      trigger: { on: "action", label: "Search the alcove", where: { dungeon: D, level: 1, wall: "9,1:north" } },
      steps: [text("Behind a fallen hanging in the alcove, two flasks of holy water sit where a priest left them a century ago, the wax seals unbroken."), grantItem("holy_water", 2)],
    },
    { id: "crypt", name: "The crypt", trigger: { on: "area", ...area(1, "crypt") }, steps: [text("Letters run around the vault: HERE LIE THE GREYMANTLES, WHO KEPT THE HILL. LET THEM KEEP IT STILL.", "The crypt")] },
    { id: "well-room", name: "The well", trigger: { on: "area", ...area(1, "well-room") }, steps: [text("Down in the well, far below, a fire flickers. You hear voices: barking, laughing voices. Gnolls.")] },

    // Level 2.
    { id: "l2-arrive", name: "The mine", trigger: { on: "area", ...area(2, "well-bottom") }, steps: [text("The rungs end in cold water up to your shins. The walls here are cut, not built: a dwarven mine, its galleries reaching off into the dark.", "Kel Durran")] },
    {
      id: "mushrooms",
      name: "The mushrooms",
      trigger: { on: "area", ...area(2, "fungus-grotto") },
      steps: [
        {
          do: "who_tries",
          text: "Some of the pale mushrooms smell of bread and honey. Who knows which ones are safe to eat? (Wisdom)",
          ability: "wis",
          success: [text("The ones with grey gills are the dwarves' bread-caps, good food. You feel stronger for them."), referee({ command_type: "heal_member", source: null, character_id: "@chosen", amount: null, amount_dice: "1d6" })],
          failure: [text("Bitter! Your stomach knots, and you're sick against the wall."), referee({ command_type: "damage_member", source: null, character_id: "@chosen", amount: null, amount_dice: "1d4" })],
        },
      ],
    },
    { id: "web-shaft", name: "The web shaft", trigger: { on: "area", ...area(2, "web-shaft") }, steps: [text("A shield hangs in the webs beside the cocoon, painted with a white tower. Whoever this was, they were a knight.")] },
    {
      id: "ledger",
      name: "The foreman's ledger",
      trigger: { on: "area", ...area(2, "foreman-office") },
      steps: [
        text("The ledger's last page, in the foreman's square hand: 'Breach into old works on the bottom level. Something down there. Sealed the stair with the rune gate. It answers to the name of the first seam, as all our doors do: KELDUR. Gods keep us.'", "The ledger"),
        flag("word.known"),
        journal("The foreman's ledger: the rune gate answers to KELDUR, the name of the first seam."),
      ],
    },
    { id: "thrain-meet", name: "Meeting Thrain", trigger: { on: "area", ...area(2, "dwarf-shrine") }, steps: [say("thrain", "Stop there! You're no gnolls, and you don't smell dead. Sit, then. It's been sixty years since anyone sat at this fire.")] },
    {
      id: "thrain",
      name: "Talking to Thrain",
      trigger: { on: "action", label: "Talk to Thrain", where: area(2, "dwarf-shrine") },
      repeatable: true,
      steps: [
        {
          do: "ask",
          npc: "thrain",
          text: "Thrain pokes the fire. 'Well?'",
          choices: [
            { label: "Who are you?", steps: [say("thrain", "Thrain Ashbeard, son of the last foreman of Kel Durran. We broke into something old on the bottom level. It got out. My kin are in the barracks still, walking about. I stayed to keep the forge-father's fire lit.")] },
            {
              label: "How do we get past the rune gate?",
              if: [notSet("thrain.asked")],
              steps: [
                say("thrain", "Ah. The gate knows a word, and I know it. But my father's hammer is in the assay room, and a grey filth lies over the drain there, and I'm too old to fight it."),
                { do: "ask", npc: "thrain", text: "Bring me the hammer, and I'll give you the word.", choices: [{ label: "We'll bring it.", steps: [flag("thrain.asked"), journal("Thrain Ashbeard will tell us the rune gate's word for his father's hammer, in the assay room.", "thrain")] }, { label: "Maybe later.", steps: [] }] },
              ],
            },
            {
              label: "We found your father's hammer.",
              if: [isSet("hammer.found"), notSet("hammer.returned")],
              steps: [
                flag("hammer.returned"),
                say("thrain", "Father's hammer. Sixty years. …No, keep it. An Ashbeard hammer was made for striking, not for hanging on a wall. Strike the Hollow King's servants with it. The word is KELDUR, the first seam. And take this horn; it was his too, and he'd want it to go back up into the light."),
                referee({ command_type: "grant_valuable", source: null, character_id: "@first", kind: "jewellery", name: "Mithril-chased horn", phrase: "a mithril-chased horn", value_gp: 1000, weight_coins: 20 }),
                flag("word.known"),
                journal("Thrain says the rune gate's word is KELDUR.", "thrain"),
              ],
            },
            { label: "Goodbye.", steps: [say("thrain", "Mind the floor in the old gallery past the webs. It's rotten.")] },
          ],
        },
      ],
    },
    {
      id: "rune-gate",
      name: "The rune gate",
      trigger: { on: "action", label: "Speak at the rune gate", where: area(2, "rune-gate") },
      conditions: [notSet("gate.open")],
      repeatable: true,
      steps: [
        {
          do: "input",
          text: "The runes on the black door wait. What word do you speak?",
          answers: [{ match: ["keldur"], steps: [referee(doorState(2, 19, 13, "south", true)), flag("gate.open"), text("The runes flare white, one after another, and the black door swings inward without a sound.")] }],
          otherwise: [text("The runes stay dark.")],
        },
      ],
    },

    // Level 3.
    { id: "l3-arrive", name: "The temple", trigger: { on: "area", ...area(3, "temple-landing") }, steps: [text("The stair breaks through into older stonework. Suns are carved everywhere, and every one has been chiselled blind. Somewhere ahead, voices chant one word over and over: 'Hollow. Hollow. Hollow.'", "The Hollow Temple")] },
    { id: "sable-diary", name: "Mother Sable's diary", trigger: { on: "area", ...area(3, "sable-chamber") }, steps: [text("Mother Sable's diary lies open: '…when the stone is fully dark, the King will wake. The ogre will guard it until then. Gorrash hates the light. Good.'"), journal("Mother Sable meant to let the Sunstone burn out on the Hollow King's altar, guarded by the ogre Gorrash.", "sable")] },
    { id: "sanctum", name: "The sanctum", trigger: { on: "area", ...area(3, "sanctum") }, steps: [text("Gorrash lifts his head from his chains and bellows. On the altar behind him, the Sunstone flickers like a dying coal.", "Gorrash the Chained", { monster: gorrash })] },
    {
      id: "sun-disc",
      name: "The sun disc",
      trigger: { on: "action", label: "Press the sun disc", where: { dungeon: D, level: 3, wall: "11,4:north" } },
      steps: [referee(doorState(3, 11, 4, "north", true)), text("The stone sun sinks into the wall with a click, and a section of the north wall swings back into darkness.")],
    },
    { id: "treasury", name: "The treasury", trigger: { on: "area", ...area(3, "treasury") }, steps: [text("The cult's treasury: tithes from every village it has crept into, for a hundred years.", "The treasury", { scene: "treasure_hoard" })] },
    {
      id: "orsa",
      name: "Saint Orsa's shrine",
      trigger: { on: "action", label: "Pray at the shrine", where: area(3, "orsa-shrine") },
      steps: [text("You kneel before the smokeless lamp. For a moment the little room is full of warm light, and your wounds close.", "Saint Orsa", { scene: "shrine" }), referee({ command_type: "heal_member", source: null, character_id: "@party", amount: null, amount_dice: "2d6" })],
    },
    { id: "ossuary", name: "The ossuary", trigger: { on: "area", ...area(3, "ossuary") }, steps: [text("One wall of skulls in the north-west corner has been stacked differently from the rest, around something.")] },
  ];
  bx.events = events;
  return { doc, bx };
}
