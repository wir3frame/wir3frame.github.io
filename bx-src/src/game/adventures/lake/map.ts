// The country of "The Day the Lake Went Out": the bed of Lake Orrin and the shore round it. The map is a bowl,
// and its four lands lie one inside another: the deeper the party goes, the worse it gets.
import type { Terrain, ZoneSpec } from "../../../engine/bxapi";
import { hexAt } from "../../../hex/geometry";
import type { Size } from "../../../module/settlement";
import { type Land, LEGEND as CINDER_LEGEND, table } from "../cinder/map";

export const LEGEND: Record<string, Terrain> = CINDER_LEGEND;
export const LAND = [
  "mmmmhhhfffhhmmmmmmmm",
  "mmhhhffggggcchhhmmmm",
  "mhhffgsccwgcwbhchhmm",
  "mhfffgccwcbbcwbbghhm",
  "hhffggwcchbhfbhbwghm",
  "hffsscccbhfffbhhbcgh",
  "hffgswchbbdbbdbhhcgh",
  "hhfgcwwhdbdbddfhcwgh",
  "hffgcwchbbwddfffhcwg",
  "hhfggwcbbcwdfffhcwbh",
  "mhhhhgwwcbdbfhfcwcgh",
  "mmhhfgcwwchcwhccwghm",
  "mmhhffggcwwccbggchhm",
  "mmmhhhffggggcghhhmmm",
  "mmmmmmhhhffhhhmmmmmm",
];
/** How deep each hex lay: 1 the old shore, 2 the Shallows, 3 the Drop, 4 the Deeps. */
const DEPTHS = [
  "11111111111111111111",
  "11111111111221111111",
  "11111112221222221111",
  "11111122222322221111",
  "11111122233333322211",
  "11111222333334332211",
  "11111223344444333211",
  "11112223444444332211",
  "11112223334443333221",
  "11111223334433332221",
  "11111122234333322211",
  "11111122223223222111",
  "11111111222222112111",
  "11111111111121111111",
  "11111111111111111111",
];
export const hexesOf = (depth: string) => DEPTHS.flatMap((row, y) => [...row].flatMap((d, x) => (d === depth ? [hexAt(x + 1, y + 1)] : [])));

export type ZoneId = "shore" | "shallows" | "drop" | "deeps";
/** The rows keep to the budget The Road to Mount Cinder's do, for the zone's lowest level: see `Land` there. */
export type LakeLand = Omit<Land, "id"> & { id: ZoneId };
export const LANDS: LakeLand[] = [
  {
    id: "shore",
    part: "1",
    name: "The Old Shore",
    levels: [3, 4],
    chance: 1,
    label: "0312",
    rows: [
      ["Families carrying chairs", "normal_human", "1d6", 2],
      ["Skeletons in fishing hats", "skeleton", "2d4+2", 3, "boathouse.done"],
      ["Boars on the beach", "boar", "1d3", 2],
      ["Orc scrap-men", "orc", "1d4+8", 3],
      ["Drowned anglers", "zombie", "1d4+3", 2, "boathouse.done"],
      ["Ogres with nets", "ogre", "1d2+1", 2],
      ["Dire wolves", "dire_wolf", "1d2+1", 2],
      ["Wolves off the hills", "dire_wolf", "4", 2],
      ["Ogres with nets, and a grudge", "ogre", "1d2+2", 1],
      ["Everyone who ever fell in", "zombie", "3d6+6", 1],
    ],
  },
  {
    id: "shallows",
    part: "2",
    name: "The Shallows",
    levels: [4, 5],
    chance: 2,
    label: "0811",
    rows: [
      ["Treasure hunters, lost", "normal_human", "1d6", 2],
      ["Toads the size of ponies", "toad_giant", "1d3", 3],
      ["Beachcombing ogres", "ogre", "1d3", 2],
      ["Orc salvagers", "orc", "1d4+10", 3],
      ["Ogres off Spoil Hill", "ogre", "1d2+2", 2, "spoil-hill.done"],
      ["Lizard men", "lizard_man", "1d4+4", 2, "abbey.done"],
      ["The Company's hobgoblins", "hobgoblin", "1d6+9", 2, "bailiffs-lock.done"],
      ["Wolves that have learned to fish", "dire_wolf", "5", 2],
      ["Ogres with a whole boat", "ogre", "1d2+3", 1],
      ["Stone giants, paddling", "stone_giant", "1d4+3", 1],
    ],
  },
  {
    id: "drop",
    part: "3",
    name: "The Drop",
    levels: [5, 6],
    chance: 2,
    label: "1405",
    rows: [
      ["Salvagers who should go home", "veteran_2", "1d6", 2],
      ["Lizard men", "lizard_man", "1d6+1", 3],
      ["Ogres", "ogre", "1d3", 2],
      ["The Company's ogres", "ogre", "1d2+3", 3, "bailiffs-lock.done"],
      ["Lizard men with the abbey's candlesticks", "lizard_man", "1d6+5", 2, "abbey.done"],
      ["Trolls", "troll", "2", 2, "weed-weir.done"],
      ["Stranded crocodiles", "large_crocodile", "3", 1],
      ["A wyvern, nesting in a wreck", "wyvern", "1", 1],
      ["Wolves of the weed", "dire_wolf", "6", 1],
      ["Very stranded crocodiles", "large_crocodile", "4", 1],
      ["Ogre bailiffs, all of them", "ogre", "1d2+5", 1, "bailiffs-lock.done"],
      ["Cloud giants, looking for the lake", "cloud_giant", "1d4+2", 1],
    ],
  },
  {
    id: "deeps",
    part: "4",
    name: "The Deeps",
    levels: [6, 7],
    chance: 2,
    label: "1108",
    rows: [
      ["The oldest drowned", "zombie", "1d6", 2],
      ["Wolves gone pale", "dire_wolf", "1d4", 2],
      ["Ogres, sorry they came", "ogre", "1d4", 3],
      ["Ogres, not sorry yet", "ogre", "1d3+3", 3],
      ["Trolls of the mud", "troll", "3", 2],
      ["Crocodiles older than the lake", "large_crocodile", "4", 2],
      ["Hill giants with buckets", "hill_giant", "2", 2, "south-wheel.done"],
      ["Hill giants with more buckets", "hill_giant", "4", 3, "south-wheel.done"],
      ["Lakeworms", "purple_worm", "1d2+2", 1],
    ],
  },
];
export const landOf = (id: ZoneId) => LANDS.find((z) => z.id === id)!;

export const zones = (): ZoneSpec[] => LANDS.map((z) => ({ id: z.id, hexes: hexesOf(z.part) as ZoneSpec["hexes"], chance_in_six: z.chance, table: table(z, "lake") }));
/** The story flags the zones' tables ask about, for the placement to name. */
export const zoneFlags = () => [...new Set(LANDS.flatMap((z) => z.rows.flatMap((r) => [r[4], r[5]])).filter((x): x is string => !!x))];

export const TOWNS: { id: string; at: string; name: string; size: Size; land: ZoneId; about: string }[] = [
  {
    id: "highwater",
    at: "0506",
    name: "Highwater",
    size: "town",
    land: "shore",
    about:
      "A fishing town with a good stone quay, eleven inns and a view. The view has gone. The boats lie on their sides below the quay, and the gulls walk about between them, looking for the manager.",
  },
  {
    id: "tilt",
    at: "0806",
    name: "Tilt",
    size: "village",
    land: "shallows",
    about: "Forty boats that ran aground together and decided to be a village. No floor is level. Marbles are banned. The streets are planks, and the washing is hung from the masts.",
  },
  {
    id: "nether-orrin",
    at: "1010",
    name: "Nether Orrin",
    size: "village",
    land: "drop",
    about:
      "A stone village with weed on its roofs. It went under three hundred years ago, with everyone in it, and nobody has seen any reason to stop. They are courteous, grey and rather damp, and they would like the lake back.",
  },
];

/** The road there was before there was a lake, and the stream that still runs where all the water went. */
export const WAYS: ["road" | "river", string, ...string[]][] = [
  ["road", "The Old High Road", "0506", "0806", "0809", "1010"],
  ["river", "The Orrin", "1202", "1208"],
];

export const DOORS = {
  "toll-pier": "0408",
  boathouse: "0703",
  "pickled-cave": "0511",
  abbey: "0812",
  perpetua: "1004",
  "spoil-hill": "1503",
  "weed-weir": "1509",
  "bailiffs-lock": "1607",
  "lamp-house": "1105",
  "north-wheel": "1007",
  "south-wheel": "1309",
  plug: "1208",
} as const;
export type DoorId = keyof typeof DOORS;
