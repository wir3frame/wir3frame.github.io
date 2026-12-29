// The Iron Teeth of Blackspur: a one-level adventure for a party of six first-level characters.
//
// The Iron Teeth, a hobgoblin war-band under Warlord Gharak, have taken Blackspur Hold, the dwarves'
// old toll-hall cut into the cliff above the Kingsroad, and raid the caravans from it. The hold is a
// working war-camp, and its rooms are laid out the way the hobgoblins use them: a gate watch where
// goblin slaves stand in front of a hobgoblin with a whip, the kennel of their war-wolves beside it,
// the muster hall where the warriors sleep, the mess and the larder its rats have taken, the forge
// where a smith works by the light of caged fire beetles, the pens where the caravan folk are kept,
// the war-shrine where the shaman has raised the hold's dwarven dead as guards, and at the end of it
// all the warlord's hall, with the vault of the band's plunder behind it.
//
// The way through is a spine, not a maze: gate, watch, muster hall, forge, shrine, hall, vault. Short
// branches lead off it to the kennel, the mess and larder, the pens, and the dwarves' old mint, which
// the hobgoblins never found. The map uses `draw` in dungeon-kit.ts: rooms in rock,
// joined by passages, with no wall of no thickness.
//
// Treasure is placed by hand. Brought back to Ferrow's Crossing, with the monsters and the quests, it
// makes about 2,850 XP per member of a party of six who find all of it: enough for every class but
// the elf (4,000 XP) to reach second level, and short of a cleric's third (3,000). A party that misses
// the secret mint and both hidden caches still makes the magic-user's 2,500. test/blackspur.test.ts
// checks the sums.
import type { AdventureDocument } from "../../engine/api";
import type { Coins, DungeonSpec, WanderingTable, LevelSpec, QuestSpec, TriggerSpec, ValuableSpec } from "../../engine/bxapi";
import { blankAdventure, customCopy, payloadOf } from "../../editor/model";
import { emptySidecar } from "../../module/bxmod";
import type { BxEvent, Pic, Sidecar, Step } from "../../module/sidecar";
import { cache, draw, enc } from "./dungeon-kit";

export const BLACKSPUR_NAME = "The Iron Teeth of Blackspur";
export const BLACKSPUR_DUNGEON = "blackspur";
const D = BLACKSPUR_DUNGEON;

/** The engine's templates the module copies: monsters for its named foes, a gear item for its own items. */
export interface Templates {
  hobgoblin: Record<string, unknown>;
  medium: Record<string, unknown>;
  gear: Record<string, unknown>;
}

const coins = (c: Partial<Coins> = {}): Coins => ({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0, ...c });
const gem = (name: string, value_gp: number): ValuableSpec => ({ id: "", kind: "gem", name, phrase: "", value_gp, weight_coins: 0 });
const jewel = (name: string, value_gp: number, weight_coins = 10, phrase = ""): ValuableSpec => ({ id: "", kind: "jewellery", name, phrase, value_gp, weight_coins });
const area = (id: string) => ({ dungeon: D, level: 1, area: id });
const say = (npc: string, text: string): Step => ({ do: "say", npc, text });
const text = (t: string, title?: string, pic?: Pic): Step => ({ do: "text", text: t, ...(title ? { title } : {}), ...(pic ? { pic } : {}) });
const flag = (key: string, value: string | number | boolean = true): Step => ({ do: "flag", key, value });
const journal = (t: string, npc?: string): Step => ({ do: "journal", text: t, ...(npc ? { npc } : {}) });
const referee = (command: Record<string, unknown> & { command_type: string }): Step => ({ do: "referee", command });
const notSet = (f: string) => ({ flag: f, set: true as const, not: true });
const isSet = (f: string) => ({ flag: f, set: true as const });
const narrative = (n: Partial<Record<"refusal" | "success" | "fired" | "offer" | "progress" | "completion" | "failure" | "journal" | "guidance" | "speaker", string>>) => ({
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

export function buildBlackspur(t: Templates): { doc: AdventureDocument; bx: Sidecar } {
  const doc = blankAdventure(BLACKSPUR_NAME);
  const p = payloadOf(doc);
  p.description =
    "A hobgoblin war-band, the Iron Teeth, has taken Blackspur Hold, the dwarves' old toll-hall in the cliff above the Kingsroad. Every caravan for a month has been robbed or has vanished, and the last one took Hulda Marr, the caravan master, with it.";
  p.hooks = [
    "Reeve Marta of Ferrow's Crossing will pay for the end of the Iron Teeth, and wants their warlord's helm to prove it.",
    "Brannoc the drover's wife Hulda was taken with the last caravan. He thinks she's still alive.",
    "Blackspur Hold was a dwarven toll-hall, and dwarves never left a hall without a strongroom.",
  ];
  p.party = { min_level: 1, max_level: 1, min_size: 4, max_size: 6 };
  p.town.name = "Ferrow's Crossing";
  p.town.description = "A toll-bridge town where the Kingsroad crosses the Ferrow. The inn's yard is full of wagons that won't go any further, and their drivers drink and wait.";
  p.town.services = ["equipment", "temple healing", "treasure buyers"];

  // Items of the module's own: the vault key, and the helm that proves the warlord is dead.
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
  const vaultKey = item("vault-key", "Iron Vault Key", "iron vault keys");
  const helm = item("gharak-helm", "Gharak's Tusked Helm", "tusked helms");

  // The named foes, copied from the engine's hobgoblin (its king and bodyguards, as the rules give
  // them, made a little smaller for a first-level party: a 5 HD warlord, and 3 HD veterans for his
  // guards) and its medium (a first-level spell-caster) for the shaman.
  const foe = (template: Record<string, unknown>, name: string, plural: string, xp: number, intro: string, hd?: [number, number]) => {
    const m = customCopy("monsters", doc, template, name) as Record<string, unknown>;
    m.display_name = name;
    m.display_name_plural = plural;
    m.xp = xp;
    m.intro = intro;
    m.player_intro = intro;
    if (hd) {
      // Bigger than the template: its hit dice, and the attack roll that goes with them (B/X: THAC0 20 less the hit dice, from 2 HD up).
      const thac0 = 20 - hd[0];
      m.hit_dice = { ...(m.hit_dice as object), count: hd[0], modifier: 0, average_hp: hd[1] };
      m.thac0 = thac0;
      m.attack_bonus = 19 - thac0;
    }
    return m.id as string;
  };
  const gharak = foe(
    t.hobgoblin,
    "Warlord Gharak",
    "Warlord Gharaks",
    175,
    "A hobgoblin as big as an ogre's son, in blackened mail, a tusked iron helm on his head and a great axe across his knees.",
    [5, 22],
  );
  const guard = foe(t.hobgoblin, "Iron Tooth bodyguard", "Iron Tooth bodyguards", 35, "A hobgoblin veteran in heavy mail, his teeth filed and capped with iron.", [3, 13]);
  const ukrath = foe(t.medium, "Ukrath the Bone-Speaker", "Ukrath the Bone-Speakers", 25, "A stooped old hobgoblin in a cloak of finger bones, with a dwarf's skull for a lantern.");

  const d: DungeonSpec = p.dungeons[0]!;
  d.id = D;
  d.name = "Blackspur Hold";
  d.description = "The dwarves' toll-hall in the cliff above the Kingsroad, now the Iron Teeth's war-camp.";
  p.town.travel_turns = { [D]: 1 };
  const l: LevelSpec = d.levels[0]!;
  const bx = emptySidecar(p.name);
  bx.levels = { [`${D}:1`]: { wallset: "grey-stone" } };
  const dress = bx.levels[`${D}:1`]!;

  l.name = "Blackspur Hold";
  l.description = "A dwarven toll-hall cut into the cliff, held by the hobgoblins of the Iron Teeth.";
  l.referee_notes =
    "The Iron Teeth are disciplined: goblin slaves at the gate, warriors in the muster hall, the smith at the forge, the shaman in the war-shrine, and Warlord Gharak with two bodyguards in the great hall. The war-wolves in the kennel and the rats in the larder are theirs, more or less. Hulda Marr and two drovers are in the pens. The dwarves' mint, behind a secret door in the forge's south wall, still holds the last toll the dwarves took.";
  draw(
    l,
    [
      "..........................",
      ".KKKK..JJJJJJJJ...IIIII...",
      ".KKKK##JJJJJJJJ###IIIII...",
      ".KKKK..JJJJJJJJ...IIIII...",
      ".......JJJJJJJJ...IIIII...",
      ".......JJJJJJJJ...#.......",
      "..................#.......",
      "..................#.......",
      "..DDDDDDD....GGGGGG..HHHH.",
      "..DDDDDDD####GGGGGG##HHHH.",
      "..DDDDDDD....GGGGGG..HHHH.",
      "..DDDDDDD....GGGGGG.......",
      "...#....##........#..LLL..",
      ".EEEEE...BBBBB....###LLL..",
      ".EEEEE...BBBBB.......LLL..",
      ".EEEEE...BBBBB###CCCC.....",
      "..#.......#......CCCC.....",
      ".FFFF.....AA.....CCCC.....",
      ".FFFF.....AA..............",
      "..........................",
    ],
    {
      A: {
        id: "toll-gate",
        name: "Toll gate",
        description:
          "A road cut into the cliff ends at the hold's gate: two dwarven doors twice a man's height, one of them torn off its hinges and propped against the rock. Wagon wheels, broken crates and a dead mule lie where the Iron Teeth dumped them. A bronze plaque is set in the wall beside the gate.",
        notes: "The way in and out. The plaque gives the dwarves' toll, and a hint of their strongroom.",
      },
      B: {
        id: "gate-watch",
        name: "Gate watch",
        description:
          "The toll-hall's gatehouse. Murder holes pock the ceiling, and a barricade of wagon boards cuts the room in two. Behind it, four goblins in iron collars hold spears too long for them, and a hobgoblin with a whip stands behind them.",
        notes: "The goblins are slaves, set in front to take the first blows. The hobgoblin drives them; if he falls, they break.",
        encounter: enc(
          [
            ["hobgoblin", 1, [7]],
            ["goblin", 4],
          ],
          { aware: true, seen: true },
        ),
        features: [cache("watch-table", "A table of dice, bones and a little heap of toll money.", { coins: { gp: 30, sp: 200 } })],
      },
      C: {
        id: "kennel",
        name: "Wolf kennel",
        description:
          "The old stables, rank with wolf. Two grey war-wolves in spiked collars lunge at the ends of their chains, and their keeper, a scarred hobgoblin with a goad, steps back to let them loose.",
        notes: "The Iron Teeth ride these to the road. The collars are studded with silver from the caravans, and a drover's purse is buried in the straw.",
        encounter: enc(
          [
            ["normal_wolf", 2],
            ["hobgoblin", 1],
          ],
          { lair: true, seen: true },
        ),
        features: [
          cache("wolf-collars", "Two spiked collars studded with silver.", { valuables: [jewel("Silver-studded collar", 60, 15), jewel("Silver-studded collar", 60, 15)] }),
          cache("straw-purse", "A leather purse half-buried in the straw.", { cell: [20, 17], coins: { gp: 150 }, hidden: true, guarded: false }),
        ],
      },
      D: {
        id: "muster-hall",
        name: "Muster hall",
        description:
          "The dwarves' toll-hall, now the war-band's barracks. Sleeping mats lie in neat rows, shields and spears hang on pegs above each one, and a war-banner of iron teeth on a red field hangs from the far wall. Hobgoblins are rising from their mats and reaching for their spears.",
        notes: "Four warriors of the Iron Teeth, the rest of the band being out on the road. Their pay chest is under the banner, with bolts of silk from the last caravan.",
        encounter: enc([["hobgoblin", 4]], { lair: true, seen: true }),
        features: [
          cache("pay-chest", "An iron-bound pay chest under the war-banner.", { coins: { gp: 600, sp: 1500 } }),
          cache("silk-bolts", "Bolts of dyed silk, stacked like firewood.", {
            valuables: [jewel("Bolt of crimson silk", 200, 100), jewel("Bolt of crimson silk", 200, 100), jewel("Bolt of saffron silk", 200, 100)],
          }),
        ],
      },
      E: {
        id: "mess",
        name: "Mess hall",
        description:
          "Long tables and a cookfire with a whole sheep on the spit. Goblins in iron collars are cooking, and they turn with knives and cleavers in their hands, not sure whether to fight or to run.",
        notes: "Slave cooks. The war-band eats off plate taken from the caravans.",
        encounter: enc([["goblin", 4]], { seen: true }),
        features: [
          cache("mess-plate", "Silver plate and a drinking horn on the warlord's end of the table.", {
            valuables: [jewel("Silver platter", 100, 20), jewel("Silver platter", 100, 20), jewel("Silver platter", 100, 20), jewel("Dwarven drinking horn, banded in gold", 150, 10)],
          }),
        ],
      },
      F: {
        id: "larder",
        name: "Larder",
        description: "Hooks of meat, sacks of grain and barrels from the caravans, and over all of it, rats: rats as big as dogs, fat on the war-band's food.",
        notes: "Giant rats. Among the barrels is a small cask of pepper the hobgoblins took for gunpowder and left alone.",
        encounter: enc([["giant_rat", 8]], { lair: true, seen: true }),
        features: [
          cache("pepper-cask", "A little cask, sealed and stamped with a merchant's mark.", {
            cell: [1, 18],
            valuables: [jewel("Cask of black pepper", 400, 50, "a cask of black pepper")],
            hidden: true,
            guarded: false,
          }),
        ],
      },
      G: {
        id: "forge",
        name: "Forge",
        description:
          "The dwarves' forge, hot again. The smith, a hobgoblin in a leather apron, is beating out spearheads, and the room is lit red by two fire beetles in iron cages hung from the ceiling. As he sees you, he knocks the cages open with his hammer.",
        notes: "The smith and his lamp-beetles. Dwarven silver ingots are stacked by the anvil. The secret door to the mint is in the south wall, behind the coal heap.",
        encounter: enc(
          [
            ["hobgoblin", 1, [9]],
            ["fire_beetle", 2],
          ],
          { lair: true, seen: true },
        ),
        features: [
          cache("anvil-ingots", "Silver ingots stacked by the anvil, and a fine dagger on the bench.", {
            valuables: [jewel("Dwarven silver ingot", 200, 50), jewel("Dwarven silver ingot", 200, 50), jewel("Dwarven silver ingot", 200, 50), jewel("Dwarven silver ingot", 200, 50)],
            magic: ["dagger_plus_1"],
          }),
        ],
      },
      H: {
        id: "pens",
        name: "Slave pens",
        description:
          "Iron pens line the walls, and in them sit the caravan's people, filthy and chained: two drovers and a broad, grey-haired woman who stands up as you come in. A hobgoblin jailer sits on a stool with the keys on his belt.",
        notes: "Hulda Marr, the caravan master, and two of her drovers. The jailer fights.",
        encounter: enc([["hobgoblin", 1, [6]]], { aware: true, seen: true }),
        features: [cache("jailer-purse", "The jailer's purse.", { coins: { gp: 40 } })],
      },
      I: {
        id: "war-shrine",
        name: "War-shrine",
        description:
          "The dwarves' chapel, defiled. The Iron Teeth have heaped their war trophies on the altar: helms, shields, skulls. An old hobgoblin in a cloak of bones chants over them, and at his word the skeletons of the hold's dwarves step down from their niches, axes in their hands.",
        notes: "Ukrath the Bone-Speaker, the war-band's shaman, and the hold's dead, raised to guard his shrine. The gold war-masks of the dwarves' chieftains are among the trophies.",
        encounter: enc(
          [
            [ukrath, 1, [8]],
            ["skeleton", 4],
          ],
          { lair: true, seen: true },
        ),
        features: [
          cache("trophy-altar", "The altar, heaped with trophies.", {
            valuables: [
              jewel("Gold war-mask of a dwarf chieftain", 500, 10),
              jewel("Gold war-mask of a dwarf chieftain", 500, 10),
              jewel("Idol of the Iron Mother, in bronze and garnets", 600, 30, "the idol of the Iron Mother"),
            ],
            magic: ["potion_of_healing"],
          }),
        ],
      },
      J: {
        id: "warlord-hall",
        name: "Warlord's hall",
        description:
          "The great hall of Blackspur, where the dwarf lords sat. Their statues stand defaced at either end, braziers burn between the pillars, and chains and bones lie where the war-band feasted. Warlord Gharak rises from his seat with a great axe, and his two bodyguards close in at his sides.",
        notes:
          "The braziers light the hall, and the party sees the war-band through the doors, so it can't be surprised here. Gharak fights to the death, and so do his bodyguards while he stands. The war chest by his seat holds his helm, the vault key and the band's war-chest.",
        encounter: enc(
          [
            [gharak, 1, [20]],
            [guard, 2, [11, 10]],
          ],
          { lair: true, stance: "attacks", fixed: true, aware: true, seen: true },
        ),
        features: [
          cache("war-chest", "Gharak's war chest, beside his seat.", {
            items: [helm, vaultKey],
            coins: { gp: 1000 },
            valuables: [jewel("Torc of the Iron Teeth, in red gold", 900, 20, "the torc of the Iron Teeth")],
          }),
        ],
      },
      K: {
        id: "plunder-vault",
        name: "Plunder vault",
        description:
          "The dwarves' old strongroom, behind an iron door. The Iron Teeth have filled it with a month of caravans: chests of coin, rolls of cloth, a merchant's jewel box, a sword in a fine scabbard.",
        notes: "Locked; the key is in Gharak's war chest.",
        features: [
          cache("caravan-chests", "Chests of coin from a month of caravans.", { coins: { gp: 1400, pp: 500 } }),
          cache("jewel-box", "A merchant's jewel box, its lock already broken.", {
            valuables: [gem("Topaz", 500), gem("Topaz", 500), gem("Pearl", 500), jewel("Gold chain of office", 1000, 5, "a gold chain of office")],
            magic: ["sword_plus_1", "potion_of_healing"],
          }),
        ],
      },
      L: {
        id: "mint",
        name: "Dwarven mint",
        description:
          "A small, dry room the hobgoblins never found: the dwarves' mint, with its coin dies, scales and a counting table. On the table sit the last of the tolls the dwarves took, counted into neat stacks a hundred years ago.",
        notes: "Behind a secret door in the forge's south wall.",
        features: [cache("counting-table", "The counting table, with its stacks of old dwarven coin.", { coins: { gp: 1000 }, valuables: [gem("Bloodstone", 250), gem("Bloodstone", 250)] })],
      },
    },
    [
      [10, 17, "north", "open"],
      [10, 16, "north", "door", { look: "double" }],
      [13, 15, "east", "open"],
      [16, 15, "east", "door", { look: "braced" }],
      [9, 13, "north", "open"],
      [8, 12, "north", "door", { look: "planks" }],
      [3, 11, "south", "open"],
      [3, 12, "south", "door", { look: "planks" }],
      [2, 15, "south", "open"],
      [2, 16, "south", "door", { look: "planks" }],
      [8, 9, "east", "door", { look: "studded" }],
      [12, 9, "east", "open"],
      [18, 9, "east", "open"],
      [20, 9, "east", "door", { look: "iron" }],
      [18, 11, "south", "secret"],
      [20, 13, "east", "door", { look: "banded" }],
      [18, 8, "north", "open"],
      [18, 5, "north", "door", { look: "arched" }],
      [14, 2, "east", "door", { look: "double" }],
      [17, 2, "east", "open"],
      [7, 2, "west", "open"],
      [5, 2, "west", "locked", { key: vaultKey, look: "iron" }],
    ],
    dress,
  );
  l.entrance = [10, 18];
  const table: WanderingTable = {
    id: "blackspur-1",
    label: "Blackspur wanderers",
    min_level: 1,
    max_level: 1,
    dice: "1d6",
    rows: (
      [
        ["Iron Teeth patrol", "hobgoblin", "1d3"],
        ["Iron Teeth patrol", "hobgoblin", "1d3"],
        ["Goblin slaves on an errand", "goblin", "1d4"],
        ["Rats from the larder", "giant_rat", "1d6"],
        ["Loose fire beetles", "fire_beetle", "1d2"],
        ["War-wolves off their chains", "normal_wolf", "1d2"],
      ] as const
    ).map(([name, monster, dice], i) => ({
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
  l.wandering = { chance_in_six: 1, interval_turns: 2, table, enabled: true };

  // Wall fixtures: the toll plaque at the gate, the jailer's chains, the shrine's sconce, the forge grate.
  dress.fixtures = { "11,17:north": "plaque", "24,9:east": "chains", "22,2:east": "sconce", "13,11:west": "grate" };

  // ---- osrlib's triggers and quests --------------------------------------------------------------
  const triggers: TriggerSpec[] = [
    {
      id: "helm-taken",
      name: "Gharak's helm",
      when: { pattern_type: "item_acquired", item_id: helm },
      conditions: [],
      repeatable: false,
      chance_in_six: null,
      consequences: [{ command_type: "set_flag", source: null, key: "helm.taken", value: true }],
      narrative: narrative({ journal: "Gharak's tusked helm, heavy and black. Reeve Marta wanted proof; this is it." }),
    },
  ];
  p.triggers.push(...triggers);
  const quests: QuestSpec[] = [
    {
      id: "teeth",
      name: "Break the Iron Teeth",
      activation: { pattern: { pattern_type: "flag_set", key: "quest.teeth", value: true }, conditions: [] },
      failure: null,
      objectives: [
        {
          id: "hold",
          name: "Find the Iron Teeth's lair in Blackspur Hold",
          when: { pattern: { pattern_type: "area_entered", dungeon_id: D, level_number: 1, area_id: "gate-watch" }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "gharak",
          name: "Defeat Warlord Gharak",
          when: { pattern: { pattern_type: "monster_defeated", template_id: gharak, outcome: null }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "helm",
          name: "Bring Gharak's helm to Reeve Marta",
          when: { pattern: { pattern_type: "town_entered", town_id: null }, conditions: [{ condition_type: "has_item", item_id: helm, consumes: false, negate: false }] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 200 }],
      completion: "all",
      concludes_adventure: true,
      wins_on: "completion",
      narrative: narrative({
        offer: "Reeve Marta asked us to break the Iron Teeth and bring back their warlord's helm.",
        completion: "Reeve Marta hangs the tusked helm over the toll-house door, and by noon the first wagons are rolling out of the inn yard and up the Kingsroad.",
        speaker: "Reeve Marta",
      }),
    },
    {
      id: "hulda",
      name: "The Lost Caravan",
      activation: { pattern: { pattern_type: "flag_set", key: "hulda.sought", value: true }, conditions: [] },
      failure: null,
      objectives: [
        {
          id: "free",
          name: "Find Hulda Marr and free her",
          when: { pattern: { pattern_type: "flag_set", key: "hulda.freed", value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
        {
          id: "home",
          name: "See Hulda home to Ferrow's Crossing",
          when: { pattern: { pattern_type: "flag_set", key: "hulda.home", value: true }, conditions: [] },
          hidden: false,
          reveal_when: null,
          narrative: null,
        },
      ],
      rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 100 }],
      completion: "all",
      concludes_adventure: false,
      wins_on: "completion",
      narrative: narrative({ offer: "Brannoc the drover asked us to find his wife Hulda, taken with the last caravan.", completion: "Brannoc lifts Hulda clean off her feet.", speaker: "Brannoc" }),
    },
  ];
  p.quests.push(...quests);

  // ---- The sidecar: people, events, rumours, the warlord's battlefield ---------------------------
  bx.ruleset = { combat_mode: "tactical", tactical_side_turns: "combatants" };
  // Every room has a set piece (module/setpiece.ts), furnished for what it's for: its battlefield when
  // there's a fight there, and its things in the 3D view, where the large ones close their cells. Each
  // is the room's own squares inside a border of rock, with its doors where the map has them; every
  // keyed encounter has the party aware of it, so its set piece is always laid out.
  // Gharak's fight is on a hand-made battlefield (module/setpiece.ts): the dwarf lords' hall, its
  // pillars in two rows, braziers either side of the warlord's seat, a defaced statue in each corner,
  // the war-band's feast bones and chains on the floor, the war doors from the shrine on the east and
  // the iron door to the vault on the west.
  bx.set_pieces = {
    [`${D}:1:toll-gate`]: {
      notes: "Wreckage from the road: broken crates heaped by the gate, the dead mule under the plaque, a wagon wheel in pieces.",
      rows: ["#>>###", "#@.%%#", "#.,.%#", "#..XX#", "#.MX,#", "#>>###"],
    },
    [`${D}:1:gate-watch`]: {
      notes:
        "A barricade cuts the gatehouse in two: broken wagon boards across the middle, low enough to climb, and crates stacked at either end. The goblins hold it with their long spears; the hobgoblin stands behind them, by the watch table in the north-east corner.",
      rows: ["#>>#########", "#........TT#", "#.......M..#", "#XX,,,,,,XX#", "#......,...#", "#..@.......>", "#..,.......>", "###>>#######"],
    },
    [`${D}:1:kennel`]: {
      notes: "Straw, chains and gnawed bones; the water barrels in the north-east corner and a crate of feed in the south-west. The wolves come straight at the door.",
      rows: ["##########", ">.;;.~;;O#", ">..;%..;O#", "#;@~...;;#", "#.;..M.;.#", "#;%.;;~.;#", "#X;;..;%.#", "##########"],
    },
    [`${D}:1:muster-hall`]: {
      notes: "Two rows of sleeping mats, north and south, and the pay chest and the silk under the war-banner on the west wall. The hobgoblins form up in the middle, between the rows.",
      rows: [
        "################",
        "#=.=.=.=.=.=...#",
        "#=.=.=.=.=.=...#",
        "#X.............>",
        "#X....M.......@>",
        "#X.............#",
        "#X.............#",
        "#=.=.=.=.=.=...#",
        "#=.=.=.=.=.=..,#",
        "###>>###########",
      ],
    },
    [`${D}:1:mess`]: {
      notes: "The cookfire on the west wall, with its sheep on the spit, and two long tables at the east end. The cooks are at the fire.",
      rows: ["#####>>#####", "#.....@....#", "#......TTTT#", "#HH.%......#", "#HH.M......#", "#......TTTT#", "#..,......%#", "###>>#######"],
    },
    [`${D}:1:larder`]: {
      notes: "Sacks of grain by the door and barrels along the east wall, meat on hooks, spilt straw. The rats are everywhere.",
      rows: ["###>>#####", "#XX.@~.OO#", "#X.....OO#", "#;.%.M..O#", "#;;.,...O#", "##########"],
    },
    [`${D}:1:forge`]: {
      notes:
        "The great forge on the north wall, the anvil and the quench barrel in front of it, a bench on the south wall, and the coal heap in the south-east corner, over the secret door. The smith stands at his anvil.",
      rows: ["###########>>#", "#....HHHH....#", "#....HHHH....#", ">@...........>", ">......M.....>", "#.....N..O...#", "#..........,,#", "#.........,,,#", "#.,TT.....,,,#", "##############"],
    },
    [`${D}:1:pens`]: {
      notes: "Pens along the north and south walls, straw and chains in each; a water barrel in the corner. The jailer gets up from the middle of the room.",
      rows: ["##########", "#~;;~;;~;#", "#;;.;;.;;#", ">.@.....~#", ">....M..;#", "#;;.;;.;;#", "#~;;~;;~O#", "##########"],
    },
    [`${D}:1:war-shrine`]: {
      notes:
        "The altar heaped with trophies at the east end, braziers in the corners either side of it; the dwarves' dead stand in their niches along the north and south walls, with bones where some have already stepped down. Ukrath chants in front of the altar.",
      rows: ["############", "#...S..S..B#", "#..%.......#", ">@.........#", ">.......%..#", "#.......MAA#", "#.%.,....AA#", "#..........#", "#..S..S...B#", "#>>#########"],
    },
    [`${D}:1:plunder-vault`]: {
      notes: "Chests, casks and bales of a month of caravans stacked along the walls, and the jewel box on a trestle by the west wall.",
      rows: ["##########", "#XX.OO.XX#", "#X......X#", "#T.......>", "#T......@>", "#.M......#", "#XX.,,.XX#", "##########"],
    },
    [`${D}:1:mint`]: {
      notes: "The counting table in the middle, and the dies' striking anvil and the old coin chests in the north-east corner.",
      rows: ["########", "#....NX#", "#.....X#", ">@.TT..#", ">..TT..#", "#....M.#", "#.,....#", "########"],
    },
    [`${D}:1:warlord-hall`]: {
      notes: "Gharak and his bodyguards at the north end, by his seat. The party comes in at the war doors on the east side; the pillars break up the bodyguards' charge.",
      // The hall's own 16 by 10 squares inside a border of rock, as the editor draws a set piece from
      // a room, with its doors where the map has them: both in the hall's second cell row.
      rows: [
        "##################",
        "#S....B.%%.B....S#",
        "#......,M,.......#",
        ">..P....~~....P..>",
        ">...............@>",
        "#................#",
        "#..P..........P..#",
        "#.......,........#",
        "#.......%........#",
        "#..P..........P..#",
        "#S..............S#",
        "##################",
      ],
    },
  };
  bx.title = { subtitle: "A one-level adventure for six characters of level 1", credits: "Written for BX.", icon: "warband" };
  bx.start_text =
    "Ferrow's Crossing, on market day, and no market. The inn yard is full of wagons that won't go any further, because for a month every caravan up the Kingsroad has been robbed under Blackspur cliff, or never seen again. The drovers say it's hobgoblins, the Iron Teeth, and that they've taken the old dwarf hold in the cliff. Reeve Marta is at the toll-house, looking for swords.";
  bx.npcs = {
    marta: { name: "Reeve Marta", portrait: { preset: "captain", hair: "#8a5a3a" } },
    brannoc: { name: "Brannoc the drover", portrait: { preset: "farmer", hair: "#3a2a1a" } },
    hulda: { name: "Hulda Marr", portrait: { preset: "merchant", hair: "#b8b8b0" } },
  };
  bx.rumours = [
    { text: "The hobgoblins don't just rob the wagons, they take the drovers too. For slaves, they say." },
    { text: "Hobgoblins aren't like goblins. They march in step, and they don't run." },
    { text: "The Iron Teeth keep wolves. You'll hear them before you see the hold." },
    { text: "My grandad said the dwarves of Blackspur minted their own coin, and hid the mint so well even they forgot where.", flag: { key: "rumour.mint", value: true } },
    { text: "Their chief, Gharak, wears a helm with tusks on it. The Reeve wants it on her door." },
    { text: "There's an old hobgoblin with them who talks to bones. Talks to them, and they get up." },
  ];
  bx.art = {
    monsters: { [gharak]: "hobgoblin", [guard]: "hobgoblin", [ukrath]: "hobgoblin" },
    areas: { [`${D}:1:warlord-hall`]: `monster:${gharak}`, [`${D}:1:war-shrine`]: `monster:${ukrath}`, [`${D}:1:kennel`]: "monster:normal_wolf" },
  };

  const events: BxEvent[] = [
    // Ferrow's Crossing.
    {
      id: "marta",
      name: "Reeve Marta",
      trigger: { on: "action", label: "Go to the toll-house", where: "town" },
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [isSet("quest.teeth")],
          then: [
            {
              do: "if",
              when: [isSet("helm.taken")],
              then: [say("marta", "That's his helm. That's Gharak's helm! I'll hang it over the door, where every drover on the road can see it.")],
              else: [say("marta", "Up the Kingsroad to Blackspur cliff; you can't miss the gate. Bring me the warlord's helm.")],
            },
          ],
          else: [
            say(
              "marta",
              "Forty wagons in the yard, and not one driver will take the road. A month of it. The Iron Teeth hit a caravan, take what they like and whoever they like, and go back up into that dwarf hold in the cliff.",
            ),
            {
              do: "ask",
              npc: "marta",
              text: "Break them, and bring me their warlord's helm, and the crossing will pay you a hundred crowns. Whatever's in the hold is yours. Will you go?",
              choices: [
                {
                  label: "We'll go.",
                  steps: [
                    flag("quest.teeth"),
                    journal("Reeve Marta asked us to break the Iron Teeth in Blackspur Hold and bring back Warlord Gharak's helm.", "marta"),
                    say("marta", "Good. The hold's an hour up the road. Gharak wears a helm with tusks; you'll know him."),
                  ],
                },
                { label: "Hobgoblins? How many?", steps: [say("marta", "Twenty, the drovers say, and slaves besides. They have wolves, and a chief twice the size of the rest.")] },
                { label: "Not yet.", steps: [say("marta", "Then go and drink with the drovers. You'll hear why we need you.")] },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "brannoc",
      name: "Brannoc the drover",
      trigger: { on: "action", label: "Talk to the drovers in the inn yard", where: "town" },
      conditions: [notSet("hulda.home")],
      repeatable: true,
      steps: [
        {
          do: "if",
          when: [isSet("hulda.freed")],
          then: [say("brannoc", "She's free? Where is she? I'll go and meet her on the road!")],
          else: [
            say("brannoc", "My wife Hulda ran the last caravan up the road. They found the wagons burned and the drovers gone. Not dead, gone. They take them for slaves up in that hold."),
            {
              do: "ask",
              npc: "brannoc",
              text: "If she's alive up there, will you bring her back?",
              choices: [
                {
                  label: "We'll find her.",
                  steps: [flag("hulda.sought"), journal("Brannoc the drover's wife Hulda Marr was taken with the last caravan. She may be a slave in Blackspur Hold.", "brannoc")],
                },
                { label: "We'll look out for her.", steps: [] },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "hulda-home",
      name: "Hulda comes home",
      trigger: { on: "town" },
      conditions: [isSet("hulda.freed"), notSet("hulda.home")],
      repeatable: true,
      steps: [
        flag("hulda.sought"),
        text("Hulda and her drovers walk into the inn yard, and every wagon driver in it stands up and cheers.", "Home"),
        say("hulda", "Brannoc, you great ox, put me down. Friends: the caravan's gone, but the company owes you, and the company pays its debts."),
        referee({ command_type: "grant_coins", source: null, character_id: "@first", coins: coins({ gp: 100 }), coins_dice: null }),
        flag("hulda.home"),
      ],
    },

    // Blackspur Hold.
    {
      id: "arrive",
      name: "Blackspur",
      trigger: { on: "area", ...area("toll-gate") },
      steps: [text("The road ends at a gate in the cliff. Somewhere inside, wolves are howling, and a hammer rings on an anvil, steady as a heartbeat.", "Blackspur Hold", { scene: "dungeon_gate" })],
    },
    {
      id: "plaque",
      name: "The toll plaque",
      trigger: { on: "action", label: "Read the plaque", where: { dungeon: D, level: 1, wall: "11,17:north" } },
      steps: [
        text(
          "The bronze plaque is in dwarvish and the trade tongue: 'BLACKSPUR. TOLL: ONE SILVER THE WHEEL, ONE COPPER THE HOOF. COIN OF THE HOLD STRUCK HERE, BEHIND THE FIRE.' Someone has scratched iron teeth across it.",
          "The plaque",
        ),
        flag("plaque.read"),
      ],
    },
    {
      id: "muster",
      name: "The muster hall",
      trigger: { on: "area", ...area("muster-hall") },
      steps: [text("Every mat has a shield and spear hung over it, every spear is sharp, and every shield is painted the same: iron teeth on red. This is no rabble.")],
    },
    {
      id: "forge",
      name: "The forge",
      trigger: { on: "area", ...area("forge") },
      conditions: [isSet("plaque.read")],
      steps: [text("'Struck here, behind the fire,' the plaque said. The coal heap is piled against the south wall, and the wall behind it is dressed stone, not rough rock.")],
    },
    {
      id: "hulda",
      name: "Hulda in the pens",
      trigger: { on: "area", ...area("pens") },
      conditions: [notSet("hulda.freed")],
      repeatable: true,
      steps: [
        say("hulda", "You're not hobgoblins, so you'll do. Hulda Marr, caravan master. Get these chains off us."),
        {
          do: "ask",
          npc: "hulda",
          text: "The jailer's keys open every pen. Free the prisoners?",
          choices: [
            {
              label: "Free them.",
              steps: [
                flag("hulda.freed"),
                flag("hulda.sought"),
                journal("We freed Hulda Marr and her drovers from the pens in Blackspur Hold. They'll make their own way down to Ferrow's Crossing.", "hulda"),
                say(
                  "hulda",
                  "Listen. Gharak keeps two bodyguards with filed iron teeth, and they don't leave his side. The shaman in the old chapel raises the dead dwarves; holy water hurts them. And the key to their plunder is in Gharak's chest. We'll go down the road now; don't die.",
                ),
              ],
            },
            { label: "Not yet.", steps: [say("hulda", "Then be quick about it.")] },
          ],
        },
      ],
    },
    {
      id: "shrine",
      name: "The war-shrine",
      trigger: { on: "area", ...area("war-shrine") },
      steps: [text("Ukrath lifts a dwarf's skull high and screeches, and the niches in the walls rattle.", "Ukrath the Bone-Speaker", { monster: ukrath })],
    },
    {
      id: "hall",
      name: "The warlord's hall",
      trigger: { on: "area", ...area("warlord-hall") },
      steps: [text("Gharak stands, lifts his great axe, and laughs. 'Little soldiers. Come and pay the toll.'", "Warlord Gharak", { monster: gharak })],
    },
    {
      id: "vault",
      name: "The plunder vault",
      trigger: { on: "area", ...area("plunder-vault") },
      steps: [text("A month of caravans, heaped in the dwarves' strongroom.", "The plunder vault", { scene: "treasure_hoard" })],
    },
    {
      id: "mint",
      name: "The mint",
      trigger: { on: "area", ...area("mint") },
      steps: [text("The air is dry and still, and the coin on the table is stamped with a dwarf's head and a black spur. Nobody has been in here for a hundred years.", "The dwarves' mint")],
    },
  ];
  bx.events = events;
  return { doc, bx };
}
