// The country of "The Road to Mount Cinder" (WILDERNESS-PLAN W7): its land, its seven zones and who wanders
// them, its towns, roads and rivers. Brackenford stands in the middle, and everything lies the way its
// wardstones point: the Thornwood west, the downs and the Rimefang north, Varnholt east, Mount Cinder south.
import type { Adventure, Terrain, WanderingTable, ZoneSpec } from "../../../engine/bxapi";
import { hexAt } from "../../../hex/geometry";
import { type RouteKind, layRoute, lineTo } from "../../../editor/world-model";
import type { Size } from "../../../module/settlement";

export const LEGEND: Record<string, Terrain> = { g: "grassland", c: "clear", s: "settled", f: "forest", h: "hills", m: "mountains", w: "swamp", b: "barren", d: "desert", "~": "water" };
/** The land, a row at a time. */
export const LAND = [
  "~~~hhchhhhmmmmmmmmmbbdbb",
  "~~~hchhchhmmmmmmmmmbbddd",
  "~~~cchhcchmmmmbmmmbbbddd",
  "~~hhcchhchbmmmbmmmbbdddd",
  "~~hhchhccchmmbbmmhbbdmdd",
  "~~ffgchhchhhbmbhhbbdddmd",
  "~~fffffchhgggggggcbddddd",
  "~~ffffffgggsssgggccgddgg",
  "~gfffffffgssssgggchgwwgg",
  "~gfgffwwwgsssggfhgcgwwwg",
  "~cffwfffggsssgghhgcgwwwg",
  "~~gcffffgggsssgggcggwwgg",
  "~~~cggghgghggggbbbcgwggg",
  "~~~~~cgghggcggbbbmbbcggb",
  "~~~~~~~~hghcgbbbmmmmbbbb",
  "~~~~f~~~~~ccgbbmmmmmmmbb",
  "~~~fh~~g~~~cgbbmmmmmmbbm",
  "~~~~~~~hh~~~cbbbmmmmbbmm",
  "~~~~~~~~~~~~~~bbbbmmbbbb",
  "~~~~~~~~~~~~~~~~~bbb~~bb",
  "~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~hg~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~",
];
/** From this row down it's the Long Deep; above it, the Gulf. */
const DEEP = 21;
/** Which zone each hex of the mainland is in. The islands (8), the Gulf (9) and the Long Deep (0) need no marking. */
const PARTS = [
  "...333333344444444445555",
  "...333333344444444445555",
  "...333333344444444455555",
  "..3333333344444444455555",
  "..3333333334444444455555",
  "..2223333334444445555555",
  "..2222233311111155555555",
  "..2222222111111155555555",
  ".72222222111111115555555",
  ".77222222111111115555555",
  ".77222222111111115555555",
  "..7722227111111155555555",
  "...777777711111166655555",
  ".....7777711111666666666",
  "........7777766666666666",
  "..........77766666666666",
  "...........7766666666666",
  "............766666666666",
  "..............6666666666",
  ".................666..66",
];

export type ZoneId = "hearthlands" | "thornwood" | "downs" | "rimefang" | "marches" | "cinder" | "coast" | "isles" | "gulf" | "deep";
/** `count` is dice, or a plain number. */
export type Row = [name: string, monster: string, count: string, rolls: number, unless?: string, once?: string];
export interface Land {
  id: ZoneId;
  part: string;
  name: string;
  levels: [number, number];
  /** Chances in six of a meeting each day. */
  chance: number;
  /** Where its name is written on the players' map. */
  label: string;
  /**
   * Who comes, on a d20. Seven rolls are easy for the zone's lowest level, nine fair, three hard, and the last
   * deadly but slow, talkative or seen from far off. The numbers keep close to their average, because one bad
   * roll of wide dice loses a fair fight (test/cinder-balance.ts has the measurements). A row stops coming once its `unless` flag is set, and
   * doesn't begin until its `once` flag is.
   */
  rows: Row[];
}
export const LANDS: Land[] = [
  {
    id: "hearthlands",
    part: "1",
    name: "The Hearthlands",
    levels: [1, 2],
    chance: 1,
    label: "1308",
    rows: [
      ["Pilgrims", "acolyte", "1d3", 2],
      ["Merchants", "trader", "1d3", 2],
      ["Kobolds", "kobold", "1d6", 2],
      ["Giant rats", "giant_rat", "1d6+1", 1],
      ["Goblins", "goblin", "1d4+2", 3, "cackling-holes.done"],
      ["Bandits", "bandit", "1d3+2", 2],
      ["Orcs", "orc", "1d3+2", 2],
      ["Wolves", "normal_wolf", "1d2", 2],
      ["Hobgoblins of the Iron Teeth", "hobgoblin", "1d2+3", 2, "helm.taken"],
      ["Ashen Hand zealots", "veteran_1", "5", 1, undefined, "ward3.set"],
      ["Burned folk, walking", "zombie", "2d4", 1],
    ],
  },
  {
    id: "thornwood",
    part: "2",
    name: "The Thornwood",
    levels: [2, 3],
    chance: 2,
    label: "0608",
    rows: [
      ["Elves", "elf_monster", "1d4", 2],
      ["Wolves", "normal_wolf", "1d2", 2],
      ["Goblins", "goblin", "1d6+1", 2, "cackling-holes.done"],
      ["Pixies", "pixie", "1d4", 1],
      ["Gnolls", "gnoll", "1d2+2", 3, "ward2.set"],
      ["Bandits", "bandit", "1d6+4", 2, "blind-tower.done"],
      ["Black bears", "black_bear", "2", 2],
      ["Hobgoblins", "hobgoblin", "1d3+3", 2],
      ["Bugbears", "bugbear", "3", 2],
      ["Ashen Hand outriders", "veteran_2", "5", 1, undefined, "ward4.set"],
      ["Treants", "treant", "1d4+1", 1],
    ],
  },
  {
    id: "downs",
    part: "3",
    name: "The Barrow Downs",
    levels: [3, 4],
    chance: 2,
    label: "0604",
    rows: [
      ["Shepherds", "normal_human", "1d6", 2],
      ["Skeletons", "skeleton", "2d4+2", 3, "ward3.set"],
      ["Boars", "boar", "1d3", 2],
      ["Orcs", "orc", "1d4+8", 3, "kingsdown.done"],
      ["Zombies", "zombie", "1d4+3", 2, "ward3.set"],
      ["Ogres", "ogre", "1d2+1", 2],
      ["Dire wolves", "dire_wolf", "1d2+1", 2],
      ["A dire wolf pack", "dire_wolf", "4", 2],
      ["Ogres in a temper", "ogre", "1d2+2", 1],
      ["A dead company", "zombie", "3d6+6", 1],
    ],
  },
  {
    id: "rimefang",
    part: "4",
    name: "The Rimefang",
    levels: [4, 5],
    chance: 2,
    label: "1503",
    rows: [
      ["Dwarves", "dwarf_monster", "1d6", 2],
      ["Dire wolves", "dire_wolf", "1d3", 3],
      ["Ogres", "ogre", "1d3", 2],
      ["Ogres of the Stair", "ogre", "1d2+2", 3, "cartbreaker.done"],
      ["White apes", "ape_white", "1d2+2", 2],
      ["Hobgoblins", "hobgoblin", "1d6+9", 2],
      ["Hill giants", "hill_giant", "2", 2, "cartbreaker.done"],
      ["A troop of white apes", "ape_white", "1d2+4", 2],
      ["Winter-hungry wolves", "dire_wolf", "5", 1],
      ["Stone giants", "stone_giant", "1d4+3", 1],
    ],
  },
  {
    id: "marches",
    part: "5",
    name: "The Varnholt Marches",
    levels: [5, 6],
    chance: 2,
    label: "2009",
    rows: [
      ["A caravan and its guards", "veteran_2", "1d6", 2],
      ["Lizard men", "lizard_man", "1d6+1", 3],
      ["Ogres", "ogre", "1d3", 2],
      ["Varn's ogres", "ogre", "1d2+3", 3, "ward5.set"],
      ["Lizard men of the temple", "lizard_man", "1d6+5", 2, "drowned-temple.done"],
      ["Trolls", "troll", "2", 2],
      ["Great crocodiles", "large_crocodile", "3", 1],
      ["A wyvern", "wyvern", "1", 1],
      ["Wolves of the Marches", "dire_wolf", "6", 1],
      ["A nest of great crocodiles", "large_crocodile", "4", 1],
      ["Ogre reavers", "ogre", "1d2+5", 1],
      ["Cloud giants", "cloud_giant", "1d4+2", 1, "stormrent.charter.done"],
    ],
  },
  {
    id: "cinder",
    part: "6",
    name: "Mount Cinder",
    levels: [6, 7],
    chance: 2,
    label: "1916",
    rows: [
      ["Bugbears", "bugbear", "1d6", 2],
      ["Dire wolves", "dire_wolf", "1d4", 2],
      ["Ogres", "ogre", "1d4", 3],
      ["Ogres of the Ash Road", "ogre", "1d3+3", 3],
      ["Trolls", "troll", "3", 2],
      ["Fire giants", "fire_giant", "2", 2, "ward6.set"],
      ["Hell hounds", "hellhound_4", "1d4+1", 2],
      ["Hill giants", "hill_giant", "4", 2],
      ["Hounds of the Ashen King", "hellhound_6", "3", 1],
      ["Purple worms", "purple_worm", "1d2+2", 1],
    ],
  },
  {
    id: "coast",
    part: "7",
    name: "The Gull Coast",
    levels: [2, 3],
    chance: 2,
    label: "0714",
    rows: [
      ["Fisherfolk", "normal_human", "1d6", 2],
      ["Merchants", "trader", "1d4", 3],
      ["Giant crabs", "crab_giant", "1d2", 2],
      ["Buccaneers", "buccaneer", "1d6+4", 3],
      ["Smugglers", "bandit", "1d4+5", 2, "singing-cave.done"],
      ["Lizard men", "lizard_man", "1d2+1", 2],
      ["Rock baboons", "rock_baboon", "1d2+2", 2],
      ["Pirates", "pirate", "1d3+8", 2],
      ["Bugbears", "bugbear", "3", 1],
      ["Drowned sailors", "zombie", "2d6+6", 1],
    ],
  },
  {
    id: "isles",
    part: "8",
    name: "The Gull Isles",
    levels: [3, 4],
    chance: 2,
    label: "0518",
    rows: [
      ["Castaways", "normal_human", "1d3", 2],
      ["Rock baboons", "rock_baboon", "1d2+1", 3],
      ["Giant crabs", "crab_giant", "1d2", 2],
      ["Pirates ashore", "pirate", "1d3+8", 3, "pirates-hold.done"],
      ["Lizard men", "lizard_man", "1d2+3", 2],
      ["Harpies", "harpy", "1d2+2", 2],
      ["Drowned sailors", "zombie", "1d3+3", 2],
      ["A cliff full of harpies", "harpy", "5", 3],
      ["A whole drowned crew", "zombie", "2d6+6", 1],
    ],
  },
  {
    id: "gulf",
    part: "9",
    name: "The Gulf",
    levels: [3, 4],
    chance: 2,
    label: "0815",
    rows: [
      ["Fishing boats", "normal_human", "1d6", 2],
      ["Merchantmen", "trader", "1d4+2", 3],
      ["Bull sharks", "bull_shark", "1d2", 2],
      ["Pirates", "pirate", "1d3+8", 3, "pirates-hold.done"],
      ["Buccaneers", "buccaneer", "1d4+7", 2],
      ["Mermen", "merman", "1d4+7", 2],
      ["Mako sharks", "mako_shark", "1d2+1", 1],
      ["Killer whales", "killer_whale", "2", 1],
      ["Two crews of buccaneers", "buccaneer", "14", 1],
      ["Sea serpents", "sea_serpent_lesser", "3", 1],
      ["Bull sharks in a frenzy", "bull_shark", "8", 1],
      ["A pod of killer whales", "killer_whale", "4", 1],
    ],
  },
  {
    id: "deep",
    part: "0",
    name: "The Long Deep",
    levels: [5, 6],
    chance: 2,
    label: "1222",
    rows: [
      ["Whalers", "trader", "1d4+4", 2],
      ["Mermen", "merman", "1d4+4", 2],
      ["Bull sharks", "bull_shark", "1d4+1", 2],
      ["Killer whales", "killer_whale", "1d2", 1],
      ["Sea serpents", "sea_serpent_lesser", "3", 2],
      ["A merman war party", "merman", "14", 2],
      ["Bull sharks in a frenzy", "bull_shark", "9", 2],
      ["Great white sharks", "great_white_shark", "2", 2],
      ["Mako sharks", "mako_shark", "5", 1],
      ["Bull sharks past counting", "bull_shark", "12", 2],
      ["Mako sharks in a pack", "mako_shark", "6", 1],
      ["A dragon turtle", "dragon_turtle", "1", 1],
    ],
  },
];

export interface TownPlace {
  id: string;
  at: string;
  name: string;
  size: Size;
  about: string;
}
export const TOWNS: TownPlace[] = [
  {
    id: "brackenford",
    at: "1109",
    name: "Brackenford",
    size: "town",
    about:
      "A river town of mills and tanneries where the Bracken bends under the hills, and four roads meet. On the green stands the Wardring, six grey standing stones around a burnt patch of grass, and in the side of every stone is an empty socket the size of a fist.",
  },
  {
    id: "ferrows-crossing",
    at: "1312",
    name: "Ferrow's Crossing",
    size: "village",
    about: "A toll-bridge village where the Kingsroad crosses the Ferrow. The inn's yard is full of wagons that won't go any further, and their drivers drink and wait.",
  },
  {
    id: "siltwick",
    at: "0410",
    name: "Siltwick",
    size: "town",
    about:
      "The last bridge on the Bracken, with the forest at its back and mud up to its knees. There's a gap on the waterfront where Wharf Street used to be. All twelve houses have sailed away, and smoke from their chimneys drifts up from somewhere downstream.",
  },
  {
    id: "pippin-end",
    at: "0905",
    name: "Pippin End",
    size: "village",
    about:
      "Cider country, high on the downs, with more trees than people. The apple fair has been postponed: at noon the entire prize orchard sank twenty feet, still in perfect rows, and the ants are carrying the judges' table down a crack in the limestone, judges and all.",
  },
  {
    id: "vesper-cross",
    at: "1405",
    name: "Vesper Cross",
    size: "town",
    about:
      "A grey town at the foot of the pass, where every road into the Rimefang begins. The dead have been performing a mystery play under the churchyard for sixty years. This week the box office started selling tickets to the living, and every buyer is missing, except for a neat pair of shoes.",
  },
  {
    id: "drymere",
    at: "2107",
    name: "Drymere",
    size: "city",
    about:
      "The city at the edge of the dry country, all white walls, brass gutters and empty fountains. The great well contains a single damp invoice. On the crag to the south a cloud giant is minting the monsoon into silver coins, and for a modest fee Drymere may buy back its own rain, one cup at a time.",
  },
  {
    id: "lastlight",
    at: "1815",
    name: "Lastlight",
    size: "village",
    about:
      "The last roofs under Mount Cinder, on the shoulder where the hot rock meets the old ice. The clock strikes twelve, a cork pops, a goose bites the mayor, and the year fails to turn, for the thirteenth night running. Above the roofs a white dragon flies home with a small, bright sunrise between her teeth.",
  },
  {
    id: "gullhaven",
    at: "0614",
    name: "Gullhaven",
    size: "town",
    about:
      "Whitewashed houses climb the cliff in steps, and every step has a gull on it. The herring fleet is in, and so is everything else that floats. Ask why nobody is sailing, and the captains look east along the cliffs and change the subject.",
  },
  {
    id: "cinderwharf",
    at: "1116",
    name: "Cinderwharf",
    size: "village",
    about: "A black shingle beach, a stone jetty, and a warehouse built to hold twice as much as anybody sends. When the wind comes off the mountain, the sheets are taken in before they turn grey.",
  },
];

/** The roads, trails and rivers, by the hexes they turn at. */
const WAYS: [kind: RouteKind, name: string, ...turns: string[]][] = [
  ["river", "The Bracken", "1006", "1109", "0909", "0410", "0211"],
  ["river", "The Ferrow", "1607", "1410", "1312", "1015"],
  ["river", "The Slake", "2011", "2014"],
  ["road", "The Mill Road", "1109", "0909", "0410"],
  ["road", "The Kingsroad", "0905", "1008", "1109", "1312", "1215", "1116"],
  ["road", "The Pass Road", "0905", "1206", "1405"],
  ["road", "The Marcher Road", "1109", "1509", "1909", "2107"],
  ["road", "The Giants' Stair", "1405", "1706", "2107"],
  ["road", "The Ash Road", "2107", "1911", "1914", "1815"],
  ["road", "The Shore Road", "0410", "0412", "0614", "0914", "1116"],
  ["trail", "The Woodward's Path", "0410", "0607", "0905"],
  ["trail", "The Cinder Track", "1116", "1415", "1815"],
  ["trail", "Blackspur Lane", "1312", "1611"],
  ["trail", "The Snow Path", "1405", "1402"],
  ["trail", "The Crag Path", "2107", "2205"],
];

/** Where each dungeon's door is. */
export const DOORS = {
  undercroft: "1109",
  blackspur: "1611",
  "cackling-holes": "1113",
  thornwood: "0708",
  lowwater: "0511",
  "blind-tower": "0507",
  barrow: "0603",
  honeycomb: "1005",
  kingsdown: "0702",
  rimefang: "1402",
  encore: "1405",
  cartbreaker: "1703",
  varnholt: "1909",
  stormrent: "2205",
  "drowned-temple": "2211",
  "ember-deep": "1917",
  longyear: "2116",
  "singing-cave": "0915",
  "pirates-hold": "0517",
} as const;
export type DoorId = keyof typeof DOORS;

const partOf = (x: number, y: number): string => (LAND[y]![x] === "~" ? (y + 1 >= DEEP ? "0" : "9") : (PARTS[y]?.[x] ?? ".") === "." ? "8" : PARTS[y]![x]!);
export const hexesOf = (part: string) => LAND.flatMap((row, y) => [...row].flatMap((_, x) => (partOf(x, y) === part ? [hexAt(x + 1, y + 1)] : [])));

/** The zone's table: its rows on a d20, one after another. */
export function table(z: Pick<Land, "name" | "levels" | "rows"> & { id: string }, prefix = "cinder"): WanderingTable {
  let next = 1;
  const flag = (key: string, negate: boolean) => ({ condition_type: "flag_equals", key, value: true, negate });
  return {
    id: `${prefix}-${z.id}`,
    label: z.name,
    min_level: z.levels[0],
    max_level: z.levels[1],
    dice: "1d20",
    rows: z.rows.map(([name, monster, count, rolls, unless, once]) => {
      const roll = next;
      next += rolls;
      return {
        roll,
        roll_max: rolls > 1 ? next - 1 : null,
        name,
        entry: { kind: "monster", monster_ids: [monster], variant_dice: null },
        count_dice: count.includes("d") ? count : null,
        count_fixed: count.includes("d") ? null : Number(count),
        requires: unless ? flag(unless, true) : once ? flag(once, false) : null,
      };
    }) as unknown as WanderingTable["rows"],
    overrides_applied: [],
  };
}

export const zones = (): ZoneSpec[] => LANDS.map((z) => ({ id: z.id, hexes: hexesOf(z.part) as ZoneSpec["hexes"], chance_in_six: z.chance, table: table(z) }));

/** The story flags the zones' tables ask about. osrlib keeps a map's flags apart, so the placement has to name them. */
export const zoneFlags = () => [...new Set(LANDS.flatMap((z) => z.rows.flatMap((r) => [r[4], r[5]])).filter((x): x is string => !!x))];

export function layWays(p: Adventure) {
  const { region } = p.setting!;
  for (const [kind, name, ...turns] of WAYS) {
    const path = turns.slice(1).reduce((way, to) => [...way, ...lineTo(region, way.at(-1)!, to)], [turns[0]!]);
    layRoute(p, kind, path, name);
  }
}
