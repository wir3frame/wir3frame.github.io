// What the site builder knows of each kind of site (WILDERNESS-PLAN W6): its floors, its rooms' names and
// descriptions, who may hold it, its walls, its mark, and what stands outside.
import type { MarkId } from "../art/map-marks";
import type { LevelSpec, Terrain } from "../engine/bxapi";
import type { Place } from "../module/battleground";
import type { WallsetId } from "../module/sidecar";
import type { SiteKind, SiteSize } from "../module/site";
import { type Floor, type Random, court, mine, rocky, towerFloor } from "./site-layouts";

// Who holds a site ---------------------------------------------------------------------------------

export interface Troupe {
  name: string;
  /** Monsters from the weakest to the strongest. The builder uses those a party of the site's level can face. */
  folk: string[];
  /** The character levels they're a fair fight for. */
  levels: [number, number];
  kinds: SiteKind[];
  /** Country they're found in. Left out: any. */
  lands?: Terrain[];
}

export const TROUPES: Record<string, Troupe> = {
  goblins: { name: "Goblins and their wolves", folk: ["goblin", "normal_wolf", "hobgoblin", "bugbear", "ogre"], levels: [1, 4], kinds: ["dungeon", "ruin", "fort", "keep", "cave", "mine", "lair"] },
  kobolds: { name: "Kobolds and vermin", folk: ["kobold", "giant_rat", "fire_beetle", "oil_beetle"], levels: [1, 2], kinds: ["dungeon", "cave", "mine", "lair"] },
  orcs: { name: "Orcs", folk: ["orc", "boar", "bugbear", "ogre", "troll"], levels: [1, 6], kinds: ["dungeon", "ruin", "fort", "keep", "mine", "cave"] },
  gnolls: { name: "Gnolls and ogres", folk: ["gnoll", "bugbear", "ogre", "troll", "hill_giant"], levels: [2, 9], kinds: ["dungeon", "ruin", "fort", "keep", "cave"] },
  bandits: { name: "Bandits", folk: ["bandit", "brigand", "veteran_2", "veteran_3", "noble"], levels: [1, 5], kinds: ["ruin", "fort", "keep", "cave", "tower", "dungeon"] },
  garrison: { name: "A lord's garrison", folk: ["veteran_1", "veteran_2", "veteran_3", "noble"], levels: [1, 6], kinds: ["keep", "fort", "tower"] },
  cult: {
    name: "A cult",
    folk: ["acolyte", "veteran_1", "zombie", "veteran_3", "crystal_living_statue", "gargoyle", "rock_living_statue"],
    levels: [1, 7],
    kinds: ["temple", "shrine", "ruin", "tower"],
  },
  undead: {
    name: "The restless dead",
    folk: ["skeleton", "zombie", "ghoul", "wight", "wraith", "mummy", "spectre", "vampire_7"],
    levels: [1, 12],
    kinds: ["ruin", "temple", "barrow", "shrine", "dungeon", "keep"],
  },
  guardians: {
    name: "Made guardians",
    folk: ["wood_golem", "crystal_living_statue", "iron_living_statue", "gargoyle", "rock_living_statue", "bone_golem", "amber_golem"],
    levels: [2, 12],
    kinds: ["tower", "temple", "shrine", "barrow", "dungeon"],
  },
  vermin: {
    name: "Vermin",
    folk: ["giant_rat", "stirge", "fire_beetle", "giant_bat", "oil_beetle", "tiger_beetle", "carcass_crawler", "driver_ant", "scorpion_giant"],
    levels: [1, 6],
    kinds: ["cave", "mine", "ruin", "dungeon", "lair", "barrow", "shrine", "tower"],
  },
  wolves: { name: "Wolves", folk: ["normal_wolf", "dire_wolf"], levels: [1, 6], kinds: ["lair"], lands: ["forest", "hills", "mountains", "grassland", "barren", "clear"] },
  bears: { name: "Bears", folk: ["black_bear", "grizzly_bear", "cave_bear"], levels: [2, 9], kinds: ["lair"], lands: ["forest", "hills", "mountains"] },
  apes: { name: "Rock baboons and white apes", folk: ["rock_baboon", "ape_white"], levels: [1, 5], kinds: ["lair", "cave"], lands: ["hills", "mountains", "jungle", "barren", "desert"] },
  owlbears: { name: "Owl bears", folk: ["owl_bear"], levels: [3, 8], kinds: ["lair"], lands: ["forest", "hills", "jungle"] },
  ogres: { name: "Ogres", folk: ["ogre"], levels: [3, 8], kinds: ["lair", "cave"] },
  trolls: { name: "Trolls", folk: ["troll"], levels: [5, 12], kinds: ["lair", "cave"], lands: ["swamp", "mountains", "hills", "forest"] },
  giants: { name: "Giants", folk: ["ogre", "hill_giant", "stone_giant", "frost_giant", "fire_giant", "cloud_giant"], levels: [6, 14], kinds: ["lair", "fort", "keep", "cave", "mine", "dungeon"] },
  manticores: {
    name: "Manticores and griffons",
    folk: ["hippogriff", "griffon", "manticore", "wyvern", "chimera"],
    levels: [3, 14],
    kinds: ["lair"],
    lands: ["hills", "mountains", "desert", "barren"],
  },
  marsh: {
    name: "Lizard men and marsh beasts",
    folk: ["lizard_man", "toad_giant", "normal_crocodile", "large_crocodile", "hydra_8"],
    levels: [2, 9],
    kinds: ["lair", "ruin", "temple", "cave", "fort"],
    lands: ["swamp", "jungle"],
  },
  troglodytes: { name: "Troglodytes", folk: ["troglodyte", "gecko", "tuatara"], levels: [2, 6], kinds: ["cave", "mine", "dungeon", "temple"] },
  pirates: { name: "Pirates", folk: ["pirate", "buccaneer", "veteran_2", "veteran_3", "noble"], levels: [1, 5], kinds: ["fort", "cave", "ruin", "keep"] },
};

/** The troupes that suit a kind of site for a party of this level, best first: those of the country it's in. */
export function troupesFor(kind: SiteKind, level: number, terrain?: Terrain | null): string[] {
  const fits = Object.entries(TROUPES).filter(([, t]) => t.kinds.includes(kind) && level >= t.levels[0] && level <= t.levels[1]);
  const here = fits.filter(([, t]) => !t.lands || !terrain || t.lands.includes(terrain));
  return (here.length ? here : fits).map(([id]) => id);
}

// The kinds ----------------------------------------------------------------------------------------

export interface FloorPlan {
  name: string;
  light: LevelSpec["light"];
  wallset: WallsetId;
  /** The level's number; a tower's floors count upwards as a dungeon's count down. */
  make: (r: Random, first: boolean, last: boolean) => Floor;
}

export interface KindSpec {
  name: string;
  about: string;
  mark: MarkId;
  scene: string;
  /** Country it suits; the first kinds that suit a hex are offered first. */
  lands: Terrain[];
  floors: (size: SiteSize, r: Random) => FloorPlan[];
  /** The role of the last room, where the leader and the hoard are. */
  last: string;
  /** Whether it has a second way in unless the author says otherwise. */
  backWay: boolean;
  /** Which way the stairs go. */
  up?: true;
  outside: Partial<Place>;
  /** What stands before the door on the battlefield outside, as rows of the set piece's characters. */
  front: string[];
  stems: string[];
  nouns: string[];
  text: string[];
}

const by = <T>(size: SiteSize, small: T, middling: T, large: T): T => ({ small, middling, large })[size];
const seedOf = (r: Random) => Math.floor(r() * 2 ** 31);
const ANY: Terrain[] = ["clear", "grassland", "settled", "city", "forest", "hills", "mountains", "barren", "desert", "jungle", "swamp"];

const cut =
  (role: string, size: number, rooms: number, finish: "cut" | "broken" | "cave" = "cut") =>
  (r: Random, first: boolean, last: boolean) =>
    rocky({ size, rooms, finish, first, last, role, seed: seedOf(r) }, r);

export const KINDS: Record<SiteKind, KindSpec> = {
  dungeon: {
    name: "Dungeon",
    about: "Rooms and corridors, one to three levels",
    mark: "dungeon",
    scene: "dungeon_gate",
    lands: ANY,
    floors: (size) =>
      Array.from({ length: by(size, 1, 2, 3) }, (_, i) => ({
        name: ["Upper halls", "Lower halls", "The deep"][i]!,
        light: "dark",
        wallset: i ? "red-dungeon" : "grey-stone",
        make: cut(i ? "deep" : "room", 21, by(size, 6, 6, 7)),
      })),
    last: "throne",
    backWay: true,
    outside: { feature: "ruins", way: "trail" },
    front: ["WW..WW", "W....W", "......"],
    stems: ["Hollow", "Undergate", "Nine Lamps", "Silent", "Broken Stair", "Greywater", "Long Dark"],
    nouns: ["Halls", "Vaults", "Deeps", "Cellars"],
    text: ["A stone door in a hillside, and steps worn hollow in the middle.", "Somebody dug this deep and well, and somebody else lives in it now."],
  },
  ruin: {
    name: "Ruin",
    about: "Broken rooms under the open sky, and a cellar below",
    mark: "ruin",
    scene: "site_ruin",
    lands: ANY,
    floors: (size) => [
      { name: "The broken halls", light: "open_sky", wallset: "grey-stone", make: cut("broken", 21, by(size, 5, 7, 9), "broken") },
      { name: "The cellars", light: "dark", wallset: "grey-stone", make: cut("cellar", by(size, 15, 15, 21), by(size, 3, 4, 6)) },
    ],
    last: "vault",
    backWay: false,
    outside: { feature: "ruins" },
    front: ["W.WW.W", "W....,", ",..,.."],
    stems: ["Roofless", "Ivy", "Crow", "Fallen", "Burnt", "Old Abbot's", "Widow's"],
    nouns: ["Hall", "Priory", "Manor", "Grange", "Walls"],
    text: ["Four walls and part of a fifth. The stairs go down to somewhere drier.", "The roof went first, then the family."],
  },
  lair: {
    name: "Lair",
    about: "Three to eight caves, one kind of monster and its young",
    mark: "lair",
    scene: "site_lair",
    lands: ["forest", "hills", "mountains", "swamp", "jungle", "barren", "desert", "grassland"],
    floors: (size) => [{ name: "The caves", light: "dark", wallset: "cave", make: cut("den", by(size, 16, 18, 21), by(size, 3, 5, 8), "cave") }],
    last: "nest",
    backWay: false,
    outside: {},
    front: ["oo..oo", "o.%..o", "..%%.."],
    stems: ["Bone", "Gnawed", "Howling", "Red", "Rank", "Claw", "Carrion"],
    nouns: ["Den", "Hole", "Hollow", "Cleft"],
    text: ["A cleft in the rock with a trampled path to it. The bones start well before the door.", "You smell it before you see it."],
  },
  fort: {
    name: "Fort",
    about: "A palisade, a yard, huts and watchtowers",
    mark: "fort",
    scene: "site_fort",
    lands: ["grassland", "clear", "hills", "forest", "barren", "swamp", "settled", "desert"],
    floors: (size) => [
      {
        name: "Inside the palisade",
        light: "open_sky",
        wallset: "wood",
        make: (r) =>
          court(
            {
              middle: { role: "yard", w: by(size, 5, 7, 8), h: by(size, 4, 5, 6) },
              gate: "gate",
              guards: by(size, ["watch"], ["watch", "watch"], ["watch", "watch"]),
              west: by(size, ["hut"], ["hut", "store"], ["hut", "store"]),
              east: by(size, ["hut"], ["hut"], ["hut", "pens"]),
              hall: { role: "longhouse", w: 5, h: 3 },
              left: "watch",
              right: "stash",
              secret: "right",
              way: "door",
            },
            r,
          ),
      },
    ],
    last: "longhouse",
    backWay: false,
    outside: { way: "trail" },
    front: ["nnn..nnn", "n......n", "n.k....."],
    stems: ["Blackstake", "Gallows", "Muddy", "Ember", "Spike", "Tanner's", "Drumhead"],
    nouns: ["Fort", "Stockade", "Camp", "Post"],
    text: ["Sharpened logs round a trampled hill, with a gate that has been mended in a hurry.", "Smoke over a stockade, and somebody on the wall looking the wrong way."],
  },
  keep: {
    name: "Keep",
    about: "A curtain wall, a gatehouse, a great hall, and cells below",
    mark: "keep",
    scene: "site_keep",
    lands: ["hills", "grassland", "clear", "settled", "mountains", "forest", "barren"],
    floors: (size) => [
      {
        name: "The keep",
        light: "daylight",
        wallset: "castle",
        make: (r) =>
          court(
            {
              middle: { role: "ward", w: by(size, 5, 7, 7), h: 5 },
              gate: "gate",
              guards: ["watch", "watch"],
              west: ["barracks", "kitchen"],
              east: by(size, ["armoury"], ["armoury", "stable"], ["armoury", "stable"]),
              hall: { role: "greathall", w: by(size, 5, 5, 7), h: 3 },
              left: "chapel",
              right: "stash",
              beyond: { role: "solar", w: 4, h: 3 },
              secret: "right",
              way: "door",
              stairs: "west",
            },
            r,
          ),
      },
      ...(size === "small" ? [] : [{ name: "The cells", light: "dark", wallset: "castle", make: cut("cell", 15, by(size, 3, 4, 6)) } as FloorPlan]),
    ],
    last: "solar",
    backWay: true,
    outside: { way: "road" },
    front: ["WWW..WWW", "W......W", ".t....t."],
    stems: ["Hawk", "Grim", "Lord's", "Ravens'", "Winter", "Stone", "Oath"],
    nouns: ["Keep", "Hold", "Castle", "Ward"],
    text: ["A square tower behind a wall, with a banner nobody in the last town could name.", "It was built to keep an army out, and it has kept several in."],
  },
  temple: {
    name: "Temple",
    about: "A nave, side chapels and a crypt",
    mark: "temple",
    scene: "site_temple",
    lands: ANY,
    floors: (size) => [
      {
        name: "The temple",
        light: "daylight",
        wallset: "temple",
        make: (r) =>
          court(
            {
              middle: { role: "nave", w: 5, h: by(size, 5, 6, 7) },
              gate: "porch",
              west: ["sidechapel", "sidechapel"],
              east: by(size, ["sidechapel"], ["sidechapel", "sidechapel"], ["sidechapel", "sidechapel"]),
              hall: { role: "sanctum", w: 5, h: 3 },
              left: "sacristy",
              right: "stash",
              secret: "right",
              way: "door",
              stairs: "left",
            },
            r,
          ),
      },
      ...(size === "small" ? [] : [{ name: "The crypt", light: "dark", wallset: "crypt", make: cut("crypt", 15, by(size, 3, 4, 6)) } as FloorPlan]),
    ],
    last: "sanctum",
    backWay: true,
    outside: { way: "trail", feature: "stones" },
    front: ["PP..PP", "......", "P....P"],
    stems: ["Dim Star", "Seventh Bell", "Drowned Sun", "Patient God", "Open Hand", "Ash Mother", "Quiet Door"],
    nouns: ["Temple of the *", "House of the *", "Sanctuary of the *"],
    text: ["Pillars, a flight of steps, and doors that were made to stand open. They're shut.", "The bell still hangs. Nobody rings it for anybody you'd want to meet."],
  },
  tower: {
    name: "Tower",
    about: "Three to six small floors, one above another",
    mark: "tower",
    scene: "site_tower",
    lands: ANY,
    floors: (size, r) => {
      const n = by(size, 3, 4, 5 + Math.floor(r() * 2));
      return Array.from({ length: n }, (_, i) => ({
        name: ["Ground floor", "First floor", "Second floor", "Third floor", "Fourth floor", "Fifth floor"][i]!,
        light: "daylight",
        wallset: "grey-stone",
        make: (q: Random, first: boolean, last: boolean) => towerFloor({ chamber: "chamber", small: "closet", first, last }, q),
      }));
    },
    last: "top",
    backWay: false,
    up: true,
    outside: { way: "trail" },
    front: [".WWWW.", "WW..WW", "......"],
    stems: ["Leaning", "Mage's", "Lightning", "Ninefold", "Blind", "Candle", "Starling"],
    nouns: ["Tower", "Spire", "Needle"],
    text: ["One tower, no village, and no good reason for either.", "There's a light at the top. It goes out when you count the windows."],
  },
  cave: {
    name: "Cave",
    about: "Natural passages, one or two levels",
    mark: "cave",
    scene: "site_cave",
    lands: ["hills", "mountains", "forest", "barren", "desert", "jungle", "swamp"],
    floors: (size) => [
      { name: "The upper caves", light: "dark", wallset: "cave", make: cut("cavern", 21, by(size, 5, 6, 8), "cave") },
      ...(size === "small" ? [] : [{ name: "The lower caves", light: "dark", wallset: "cave", make: cut("cavern", 18, by(size, 4, 4, 6), "cave") } as FloorPlan]),
    ],
    last: "nest",
    backWay: true,
    outside: {},
    front: ["oo..oo", "o....o", "......"],
    stems: ["Dripping", "Echo", "Smoking", "Cold", "Whispering", "Milk", "Blind Fish"],
    nouns: ["Caves", "Cavern", "Grotto", "Holes"],
    text: ["Cold air comes out of the hill, steadily, as if it were asleep.", "The way in is low. The way on isn't."],
  },
  mine: {
    name: "Mine",
    about: "A main gallery with side workings, one or two levels",
    mark: "mine",
    scene: "site_mine",
    lands: ["hills", "mountains", "barren", "desert"],
    floors: (size) =>
      Array.from({ length: by(size, 1, 2, 2) }, (_, i) => ({
        name: ["The upper workings", "The lower workings"][i]!,
        light: "dark",
        wallset: "cave",
        make: (r: Random, first: boolean, last: boolean) => {
          const f = mine({ side: "seam", end: last ? "face" : "winch", rows: by(size, 3, 2, 3), first, secret: last }, r);
          return last ? f : { ...f, on: f.rooms[0]!.cells[0]! };
        },
      })),
    last: "face",
    backWay: true,
    outside: { way: "trail" },
    front: ["oo..oo", "oc...X", "....XX"],
    stems: ["Old Copper", "Dead Canary", "Deepdelve", "Sorrow", "Tin Penny", "Lucky", "Number Nine"],
    nouns: ["Mine", "Diggings", "Workings", "Shaft"],
    text: ["A timbered hole, a rusted cart, and a notice about wages.", "The company left in one night and never sent for its tools."],
  },
  barrow: {
    name: "Barrow",
    about: "A few rooms under a mound, and one that's hidden",
    mark: "barrow",
    scene: "site_barrow",
    lands: ["grassland", "clear", "hills", "barren", "forest", "swamp", "settled"],
    floors: (size) => [
      {
        name: "Under the mound",
        light: "dark",
        wallset: "crypt",
        make: (r) =>
          court(
            {
              middle: { role: "antechamber", w: 3, h: by(size, 2, 3, 5) },
              west: by(size, ["grave"], ["grave"], ["grave", "grave"]),
              east: by(size, ["grave"], ["grave"], ["grave", "grave"]),
              hall: { role: "burial", w: 5, h: 3 },
              beyond: { role: "stash", w: 3, h: 2 },
              secret: "beyond",
              way: "door",
            },
            r,
          ),
      },
    ],
    last: "burial",
    backWay: false,
    outside: { feature: "stones" },
    front: ["i.ii.i", "......", "i....i"],
    stems: ["King's", "Sleeper's", "Long", "Nameless", "Antler", "Spear", "Crooked"],
    nouns: ["Barrow", "Mound", "Howe"],
    text: ["A long green mound with a stone set in its end. The stone has been moved.", "Sheep won't graze on it."],
  },
  shrine: {
    name: "Shrine",
    about: "A few rooms, a guardian and a secret",
    mark: "shrine",
    scene: "site_shrine",
    lands: ANY,
    floors: (size) => [
      {
        name: "The shrine",
        light: "daylight",
        wallset: "temple",
        make: (r) =>
          court(
            {
              middle: { role: "forecourt", w: by(size, 3, 5, 5), h: by(size, 2, 3, 5) },
              west: by(size, ["cellroom"], ["cellroom"], ["cellroom", "cellroom"]),
              east: by(size, ["cellroom"], ["cellroom"], ["cellroom", "cellroom"]),
              hall: { role: "holy", w: 3, h: 3 },
              left: "stash",
              secret: "left",
              way: "door",
            },
            r,
          ),
      },
    ],
    last: "holy",
    backWay: false,
    outside: { way: "trail", feature: "stones" },
    front: ["S....S", "......", "f.ff.f"],
    stems: ["Pilgrim's", "Weeping", "Moss", "Three Candles", "Forgotten", "White Hart", "Rain"],
    nouns: ["Shrine", "Rest", "Chapel"],
    text: ["A small stone house for a small god. Somebody has been taking the offerings.", "The lamp by the door is lit. There's no oil in it."],
  },
};

/** The kinds that suit a hex's country, the most particular first. */
export const suitedKinds = (terrain: Terrain | null): SiteKind[] =>
  (Object.keys(KINDS) as SiteKind[]).filter((k) => !terrain || KINDS[k].lands.includes(terrain)).sort((a, b) => KINDS[a].lands.length - KINDS[b].lands.length);

// Rooms --------------------------------------------------------------------------------------------

type Words = [name: string, description: string][];

export const ROOM_WORDS: Record<string, Words> = {
  room: [
    ["Guardroom", "A bench, a brazier gone cold, and hooks for more shields than are here."],
    ["Dry fountain", "A stone basin with a green ring where the water stood."],
    ["Dining hall", "Long tables, every one hacked by somebody with a knife and nothing to say."],
    ["Mosaic floor", "Small tiles show a hunt. The hunters' faces have been picked out."],
    ["Broken stores", "Shelves on three walls, and what was on them on the floor."],
    ["Bunkroom", "Stone bunks, three high. Somebody has slept in the lowest, lately."],
    ["Hall of niches", "Two rows of empty niches. The dust shows what stood in them, and that it walked."],
    ["Old kitchen", "A hearth you could roast an ox in, and the ox's bones."],
    ["Tally room", "Marks cover the walls in fives, from the floor to as high as a tall man can reach."],
  ],
  deep: [
    ["Flooded step", "The floor drops a foot, and the last inch of it is black water."],
    ["Iron cages", "Cages hang from the roof at the height of your eyes. Their doors are open."],
    ["Gallery of masks", "Forty plaster faces, asleep. One has its eyes open."],
    ["Well room", "A well with no rope. Something at the bottom breathes in when you lean over."],
    ["Ash pit", "Grey ash to the ankle, with buttons in it."],
    ["Cracked vault", "The roof has split, and roots as thick as a wrist hold it up."],
    ["Chain room", "Chains run from the floor into the dark overhead, and they're taut."],
    ["Painted room", "Red ochre hands, all lefts, climb the walls."],
  ],
  throne: [
    ["The low throne", "A stone chair on three steps, worn to fit something wider than a man."],
    ["The pillared hall", "Pillars march off into the dark, and the torchlight stops at the second row."],
  ],
  broken: [
    ["Roofless hall", "Beams lie where they fell. Nettles have the middle of the floor."],
    ["Old cloister", "An arcade round a square of long grass. Half its arches stand."],
    ["Chimney room", "One wall, one chimney, and a jackdaw who thinks both are hers."],
    ["Cook's yard", "A bread oven, cracked across, with a nest in it."],
    ["Stair to nowhere", "Nine good steps up to the open air."],
    ["Rose garden", "Briars have taken the room by force and hold it against all comers."],
    ["Fallen gable", "The end wall lies flat in one piece, window and all."],
    ["Rain cistern", "A tank of green water with the sky in it."],
    ["Bare chamber", "Plaster still clings to one corner, blue, with a painted star."],
  ],
  cellar: [
    ["Wine cellar", "Racks to the roof, and one bottle nobody could reach."],
    ["Root cellar", "Something in here was turnips."],
    ["Coal hole", "A chute from above lets in a square of grey light."],
    ["Boiler room", "A copper the size of a cart, green all over."],
    ["Bricked arch", "An arch filled with newer brick. The mortar has been picked at from this side."],
    ["Damp store", "Barrels, burst and rusted into flowers of iron."],
  ],
  vault: [["The strongroom", "The door was iron. It's leaning on the far wall, a long way from its hinges."]],
  den: [
    ["Bone litter", "Bones to the ankle, cracked for the marrow and sorted by nobody."],
    ["Low cave", "You stoop, and hope that nothing in here does."],
    ["Scratching wall", "The rock is polished to shoulder height, and the shoulder was high."],
    ["Meat store", "A deer, part of a mule, and a boot."],
    ["Wet cave", "Water runs down one wall into a pool that something drinks from."],
    ["Shed skins", "Old hair and hide in drifts against the walls."],
    ["Draughty cleft", "A crack in the roof lets in a line of day."],
    ["The narrow place", "Two could stand here abreast. They'd regret it."],
  ],
  nest: [["The nest", "Branches, hides and a cartwheel, trodden into a ring. The warm middle of it is occupied."]],
  yard: [["The yard", "Mud, straw, a chopping block and a well. Every door in the place opens onto it."]],
  gate: [["The gate", "Two leaves of heavy timber and a bar that takes three to lift. A place to stand and shout 'Halt'."]],
  watch: [
    ["Watchtower", "A ladder, a horn on a hook, and a view of the road."],
    ["Guard post", "A stool, a brazier and a game of dice, left at an interesting point."],
    ["Corner tower", "Arrow slits on two sides, and arrows in a barrel below them."],
  ],
  hut: [
    ["Sleeping hut", "Straw, blankets and boots, all of them in one heap."],
    ["Smoky hut", "A fire in the middle and no chimney. The occupants have views on this."],
  ],
  store: [["Store hut", "Sacks of meal, a side of bacon, and rope. Most of it has some other village's mark on it."]],
  pens: [["Beast pens", "Hurdles, dung and a chain with a very large collar."]],
  longhouse: [["The longhouse", "Shields down both walls, a fire pit down the middle, and a high seat at the end of it."]],
  ward: [["The ward", "A paved court with the tower's shadow lying across it. Arrow slits look down on every stone."]],
  barracks: [["Barracks", "Twelve cots in two rows, made up so tightly that a coin would bounce."]],
  kitchen: [["Kitchen", "Copper pans, a spit with a dog-wheel, and a smell of onions."]],
  armoury: [["Armoury", "Racks, whetstones and oil. The good swords are elsewhere, in people's hands."]],
  stable: [["Stables", "Eight stalls. The horses are gone, and the grooms left in no better order."]],
  greathall: [["The great hall", "A dais, a long table, and a roof lost in old smoke. Banners hang from it like wet washing."]],
  chapel: [["Castle chapel", "A small altar and one good window. The family's names go round the wall, and stop."]],
  solar: [["The lord's chamber", "A curtained bed, a map table and a fire. Whoever holds the keep holds it from here."]],
  cell: [
    ["Cells", "Four doors with a grille in each. Straw, a bucket, and a calendar scratched by an optimist."],
    ["Gaoler's room", "A chair, a ring for keys and a very thick stick."],
    ["Oubliette", "A round room with its only proper door in the ceiling. Somebody has since dug another."],
    ["Question room", "A table with straps. The drain in the floor is the worst thing in it."],
    ["Old undercroft", "Squat pillars hold up everything you've just walked over."],
    ["Ice cellar", "Straw, sawdust and a cold that has outlived the ice."],
  ],
  porch: [["The porch", "Worn steps under a carved arch. A stone basin holds rainwater and a dead leaf."]],
  nave: [["The nave", "Pillars, a long floor and a great deal of echo. The benches have been pushed against the walls."]],
  sidechapel: [
    ["Chapel of lamps", "A hundred little lamps on iron steps. Three are lit."],
    ["Chapel of the drowned", "Model boats hang from the roof on threads, turning."],
    ["Chapel of names", "Names are cut in every stone. The last few are in chalk."],
    ["Chapel of keys", "Keys, nailed up in thanks for doors that opened."],
  ],
  sacristy: [["Sacristy", "Robes on pegs, wax, wine, and a stair going down behind a curtain."]],
  sanctum: [["The sanctum", "Three steps up to the altar. The air is thick with a sweet smoke, and the smoke has something under it."]],
  crypt: [
    ["Founders' tombs", "Six stone people lie with their hands folded. One pair has been unfolded."],
    ["Bone wall", "Skulls and long bones, stacked as neatly as firewood."],
    ["Embalmers' room", "Jars, hooks and a slab with a groove round its edge."],
    ["Empty tomb", "The lid is off, and leans on the wall as if somebody meant to put it back."],
    ["Candle vault", "Wax has run down the steps for a hundred years and set like a waterfall."],
    ["Children's row", "Small stones in a line. Fresh flowers lie on the last."],
  ],
  chamber: [
    ["Entry hall", "A round room with a rug, a coat stand, and a coat."],
    ["Library", "Books to the ceiling. Some are chained, and one of those is pulling."],
    ["Workshop", "Glass, brass, and a bench with a burn the shape of a hand."],
    ["Star room", "A brass sky turns overhead, a little faster than it should."],
    ["Menagerie", "Cages from a cat's size to a horse's. The largest door is bent outwards."],
    ["Mirror room", "Six mirrors. You're in five of them."],
  ],
  closet: [
    ["Boot room", "One boot, and a great many spiders."],
    ["Pantry", "Jars, labelled in a hand that got worse as it went along."],
    ["Small study", "A desk, and a letter that begins 'By the time you read this'."],
    ["Bedchamber", "A narrow bed with a plank under it, and marks on the plank."],
    ["Linen room", "Sheets, folded, with moths in every fold."],
    ["Lumber room", "Broken chairs, a harp with four strings and a stuffed crocodile."],
  ],
  top: [["The high chamber", "The last floor, with windows all round and nothing above but weather."]],
  cavern: [
    ["Dripping hall", "Stone teeth above and below, a bite that's been closing for ages."],
    ["Mushroom cave", "Pale caps, knee high, leaning toward your light."],
    ["Echo cave", "It gives you back your footsteps, and then a few more."],
    ["Bat roost", "The roof is moving. The floor is soft. The two facts are related."],
    ["Crystal pocket", "The walls glitter, and are worth nothing, and somebody died finding out."],
    ["Dry stream", "A bed of round stones winds across the floor."],
    ["Smoke-black cave", "Old fires have painted the roof."],
    ["Flowstone stair", "Stone has poured down the slope in steps."],
    ["Blind pool", "Still water with small white fish, who don't look up."],
  ],
  seam: [
    ["Worked-out seam", "Pick marks, and a prop with 'NOT THIS ONE' chalked on it."],
    ["Tool store", "Picks in a rack, by size. There's a gap where the biggest was."],
    ["Miners' mess", "Tin plates on a plank table, laid for eight."],
    ["Powder room", "Lamp oil, fuses, and a sign about pipes."],
    ["Sorting floor", "Two heaps, ore and waste, and little to choose between them."],
    ["Rockfall", "Half the roof is on the floor. A glove sticks out of it."],
  ],
  winch: [["Winch room", "A drum of rope as thick as an arm, and a shaft with rungs down one side."]],
  face: [["The coal-black face", "The gallery ends in a wide dark cave that the miners broke into and never finished drawing."]],
  antechamber: [["Antechamber", "Low, dry, and roofed with single slabs. Old wreaths crackle underfoot."]],
  grave: [
    ["Horse grave", "A horse, laid on its side with its harness on."],
    ["Shield-bearers' grave", "Four dead men sit against the wall with their shields across their knees."],
    ["Pot grave", "Tall jars, sealed with wax. One is broken, and was full of honey."],
    ["Dog grave", "A hound's bones on a bed of river stones. It was somebody's favourite."],
  ],
  burial: [["Burial chamber", "A stone bier in the shape of a ship. Its passenger has gone ashore."]],
  forecourt: [["Forecourt", "Flagstones, a bay tree in a pot, and a bowl for offerings, empty."]],
  cellroom: [
    ["Keeper's cell", "A cot, a cup and a shelf of small carved birds."],
    ["Pilgrims' room", "Benches, and staves left in the corner by people who no longer needed them."],
    ["Lamp store", "Oil jars, wicks and a cat's dish."],
    ["Bath house", "A cold pool, three steps deep, with coins at the bottom."],
  ],
  holy: [["The holy place", "One statue, one lamp, and a worn place on the floor where people knelt."]],
  stash: [
    ["Hidden room", "The dust in here has never been walked on."],
    ["Behind the wall", "A space the width of a cart, with a shelf along it. Somebody wanted this forgotten."],
  ],
  culvert: [["The old drain", "A brick barrel of a tunnel, slimed to the knee. It goes under the walls."]],
};

/** What the hoard, and lesser finds, are kept in. */
export const CACHES = {
  hoard: [
    "An iron-bound chest, too heavy to have been carried in full.",
    "A heap of spoils on a spread cloak, sorted by somebody greedy and patient.",
    "A great coffer with its lid thrown back, so that its owner can look.",
  ],
  secret: ["A lead box in a niche, sealed with wax.", "A small chest wrapped in oilcloth."],
  lesser: [
    "A strongbox under a loose flagstone.",
    "A sack behind a heap of rubbish.",
    "A purse on a dead man who doesn't need it.",
    "A clay jar that rattles.",
    "A locked drawer that somebody has already forced.",
  ],
};

export const GEMS: [name: string, phrase: string, kind: "gem" | "jewellery"][] = [
  ["Garnet", "a dark garnet", "gem"],
  ["Moonstone", "a clouded moonstone", "gem"],
  ["Fire opal", "a fire opal", "gem"],
  ["Pearl string", "a string of pearls", "jewellery"],
  ["Silver torc", "a silver torc", "jewellery"],
  ["Gold ring", "a heavy gold ring", "jewellery"],
  ["Enamel brooch", "an enamelled brooch", "jewellery"],
  ["Jade cup", "a jade cup", "jewellery"],
  ["Amber beads", "a rope of amber beads", "jewellery"],
  ["Sapphire", "a pale sapphire", "gem"],
];

/** Magic by the site's level: something lasting for the hoard, and something to use up behind the secret door. */
export const MAGIC: { to: number; keep: string[]; use: string[] }[] = [
  {
    to: 3,
    keep: ["sword_plus_1", "shield_plus_1", "war_hammer_plus_1", "dagger_plus_1", "mace_plus_1", "armour_plus_1"],
    use: ["potion_of_healing", "potion_of_invisibility", "scroll_of_protection_from_undead", "potion_of_heroism"],
  },
  {
    to: 6,
    keep: ["sword_plus_1_flaming", "armour_plus_1", "ring_of_protection", "elven_cloak_and_boots", "mace_plus_2", "wand_of_paralysation"],
    use: ["potion_of_speed", "potion_of_flying", "potion_of_giant_strength", "scroll_of_protection_from_magic"],
  },
  {
    to: 14,
    keep: ["sword_plus_2", "armour_plus_2", "shield_plus_2", "ring_of_regeneration", "wand_of_lightning_bolts", "staff_of_striking"],
    use: ["potion_of_invulnerability", "potion_of_longevity", "potion_of_polymorph_self"],
  },
];
