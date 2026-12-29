// The settlement builder (WILDERNESS-PLAN W5): from a size and a seed, a whole village, town or city. It
// picks the services, their names and keepers, what's in stock, who's for hire, people to visit, errands to
// run, and rumours drawn from the zones, dungeons and named places nearby. All of it is ordinary module data
// that the author can change. Building again replaces what the builder made, and leaves the rest.
import { siteBack } from "../module/site";
import type { AdventureDocument } from "../engine/api";
import type { Adventure, Terrain, TownSpec, ZoneSpec } from "../engine/bxapi";
import type { MarkId } from "../art/map-marks";
import { HEX_DIRS, centre, neighbour } from "../hex/geometry";
import {
  type Danger,
  type District,
  type Ground,
  HEALING,
  HOME,
  type HealingId,
  type Look,
  type MagicGood,
  OFFERED,
  SERVICE_IDS,
  dangerOf,
  type ServiceId,
  type ServiceSpot,
  type Settlement,
  type Size,
} from "../module/settlement";
import type { BxEvent, HiringRules, Npc, Rumour, Sidecar, Step } from "../module/sidecar";
import { freshId, payloadOf } from "./model";
import { dropSettlement, hexesApart, setMark, sizeOf, terrainAt, walkable, zoneName } from "./world-model";

export interface TownPlan {
  size: Size;
  seed: number;
  /** Give it a new name. The builder also names a town that has none of its own yet, and then leaves the name be. */
  rename?: boolean;
  /** What stands in the picture. Left out: what suits the size and the land. */
  look?: { ground: Ground; features: Look[] };
}

export type Random = () => number;
export const randomFrom = (seed: number): Random => {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const shuffled = <T>(list: readonly T[], random: Random): T[] =>
  list
    .map((x) => [random(), x] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, x]) => x);

// What each size has -------------------------------------------------------------------------------

/** What a village shop has never had, and what a town's is out of. */
export const LACKS: Record<Size, string[]> = {
  village: [
    "battle_axe",
    "crossbow",
    "crossbow_bolts",
    "lance",
    "long_bow",
    "plate_mail",
    "pole_arm",
    "silver_dagger",
    "silver_tipped_arrow",
    "sword",
    "two_handed_sword",
    "war_hammer",
    "grappling_hook",
    "holy_water",
    "mirror",
    "thieves_tools",
  ],
  town: ["lance", "plate_mail", "silver_tipped_arrow"],
  city: [],
};
const SERVICES: Record<Size, ServiceId[]> = { village: ["shop", "temple", "inn", "hiring"], town: ["shop", "smith", "temple", "sell", "tavern", "inn", "hiring"], city: [...SERVICE_IDS] };
const HIRELINGS: Record<Size, HiringRules> = { village: { most: 2, trades: ["fighter", "porter"], levels_below: 1 }, town: { levels_below: 1 }, city: {} };
/** Up to which level of spell each size's temple casts. */
const PRIEST: Record<Size, number> = { village: 1, town: 3, city: 5 };
const AT_ONCE: Record<Size, number> = { village: 2, town: 4, city: 6 };
/** People and places to visit, and how many of those have an errand for the party. */
const VISITS: Record<Size, [number, number]> = { village: [3, 1], town: [5, 2], city: [8, 4] };
/** How far off, in hexes, the talk reaches. */
const EARSHOT: Record<Size, number> = { village: 7, town: 12, city: 99 };

const MAGIC: MagicGood[] = [
  { item: "potion_of_healing", price_gp: 200, count: 3 },
  { item: "potion_of_speed", price_gp: 350, count: 1 },
  { item: "potion_of_fire_resistance", price_gp: 250, count: 2 },
  { item: "potion_of_invisibility", price_gp: 400, count: 1 },
  { item: "scroll_of_protection_from_undead", price_gp: 400, count: 1 },
  { item: "scroll_of_protection_from_lycanthropes", price_gp: 400, count: 1 },
  { item: "dagger_plus_1", price_gp: 1500, count: 1 },
  { item: "shield_plus_1", price_gp: 2000, count: 1 },
];

// Names --------------------------------------------------------------------------------------------

const STEMS: Record<Ground | "coast", string[]> = {
  grassland: ["Barley", "Lark", "Oat", "Clover", "Plough", "Hare", "Meadow", "Thistle"],
  forest: ["Ash", "Alder", "Holly", "Rowan", "Bracken", "Hazel", "Owl", "Elder"],
  hills: ["Barrow", "Ram", "Gorse", "Harrow", "Stag", "Kestrel", "Fell", "Whin"],
  mountains: ["Stone", "Eagle", "Iron", "Cold", "Raven", "Slate", "Hammer", "Crag"],
  swamp: ["Reed", "Heron", "Mire", "Sedge", "Bittern", "Eel", "Rush", "Mallow"],
  desert: ["Dust", "Copper", "Sun", "Amber", "Falcon", "Ochre", "Salt", "Well"],
  snow: ["Frost", "Winter", "White", "Wolf", "Rime", "Fir", "Snow", "Elk"],
  coast: ["Gull", "Salt", "Tar", "Herring", "Anchor", "Cormorant", "Shell", "Storm"],
};
const ENDS: Record<Size | "coast", string[]> = {
  village: ["cote", "ley", "wick", "field", "thorpe", "combe"],
  town: ["ford", "bridge", "ton", "stead", "market", "ham"],
  city: ["gate", "burgh", "minster", "castle", "hold", "mark"],
  coast: ["haven", "mouth", "quay", "ness", "strand", "port"],
};
const WOMEN = [
  "Agna",
  "Bridda",
  "Cicely",
  "Dorrit",
  "Edda",
  "Frida",
  "Gisel",
  "Hesper",
  "Isolde",
  "Jessamy",
  "Kerra",
  "Linnet",
  "Merrin",
  "Nesta",
  "Orla",
  "Petra",
  "Rosamund",
  "Sunniva",
  "Thea",
  "Una",
  "Wenna",
  "Ysolt",
  "Averil",
  "Bettrys",
  "Clemence",
  "Damaris",
  "Elowen",
  "Honor",
];
const MEN = [
  "Aldous",
  "Barnaby",
  "Corin",
  "Dunmore",
  "Edric",
  "Fulk",
  "Garrett",
  "Hobart",
  "Ingram",
  "Jory",
  "Kemp",
  "Lorcan",
  "Marlow",
  "Noll",
  "Osbert",
  "Piers",
  "Roland",
  "Silas",
  "Tancred",
  "Ulric",
  "Wystan",
  "Yorick",
  "Ambrose",
  "Bastian",
  "Crispin",
  "Denzil",
  "Ellis",
  "Hugo",
];
const SURNAMES = [
  "Applegarth",
  "Blackthorn",
  "Copperpot",
  "Dunnock",
  "Fairweather",
  "Goodbody",
  "Hollins",
  "Kettle",
  "Longstaff",
  "Mossop",
  "Nightingale",
  "Penhallow",
  "Quickly",
  "Redfern",
  "Sparrow",
  "Tallow",
  "Underhill",
  "Wainwright",
  "Yarrow",
  "Thackeray",
  "Bellweather",
  "Crabtree",
  "Drinkwater",
  "Farthing",
  "Gathercole",
  "Hathersage",
  "Inchbald",
  "Larkin",
  "Merriweather",
  "Oldacre",
  "Pettigrew",
  "Rushton",
  "Summerscale",
  "Thornbury",
  "Whitlock",
];
const SIGNS: [string[], string[]] = [
  ["Crooked", "Drowned", "Golden", "Laughing", "Three-Legged", "Sleeping", "Painted", "Honest", "Merry", "Blind"],
  ["Badger", "Lantern", "Pike", "Goat", "Anchor", "Fiddler", "Wheel", "Heron", "Crown", "Kettle"],
];
const HOLY = ["Lamp", "Open Hand", "First Light", "Quiet Water", "Long Road", "Harvest"];

/** Who stands behind each counter: portraits from art/npcs. */
const KEEPERS: Record<ServiceId, string[]> = {
  shop: ["farmer", "merchant", "innkeeper", "lady"],
  smith: ["smith", "dwarf_smith"],
  magic: ["elf_mage", "alchemist", "hedge_witch", "sage"],
  temple: ["acolyte", "priestess", "priest"],
  sell: ["merchant", "fence", "dwarf_lord"],
  tavern: ["barmaid", "innkeeper", "minstrel"],
  inn: ["halfling_cook", "innkeeper", "barmaid"],
  hiring: ["captain", "guard", "mercenary"],
  harbour: ["merchant", "captain", "sage"],
};
const FEMALE = new Set(["barmaid", "priestess", "captain", "hedge_witch", "lady", "minstrel", "elf_scout", "mercenary", "apprentice", "cultist"]);

const ABOUT: Record<ServiceId, Record<Size, string>> = {
  shop: {
    village: "Rope, rations and lamp oil, on two shelves and a barrel. What isn't here has to be sent for, and nobody sends.",
    town: "Shelves to the ceiling, and a ladder on wheels. The dust lies only on the expensive things.",
    city: "Three floors of everything, a clerk on each, and a bell to call another.",
  },
  smith: {
    village: "",
    town: "The forge is roaring. Half the town's gate hinges wait their turn behind the swords.",
    city: "Six hammers ring out of step. Suits of mail hang from the beams like sides of beef.",
  },
  magic: { village: "", town: "", city: "The door opens by itself. Nothing on the shelves has a price on it, which is a kind of price." },
  temple: {
    village: "A shrine no bigger than a cart shed, swept twice a day. One pair of hands does all the work here, and can close a wound.",
    town: "Cool stone and beeswax. The sick wait on the benches along the wall.",
    city: "The dome is painted like the night sky. They say the high altar has called back the dead, for those who could pay.",
  },
  sell: { village: "", town: "A small window with thick bars, and behind it a pair of scales.", city: "Velvet cloths, good lamps, and two large men who don't blink." },
  tavern: {
    village: "",
    town: "Smoke, noise and cheap ale. Talk at the tables turns to the party's business.",
    city: "Four hearths and no quiet corners. Every road in the country ends at one of these tables.",
  },
  inn: {
    village: "Two rooms over the kitchen, and the whole village round the fire below. If there's news, it's told here.",
    town: "Clean beds and a locked door. The stair creaks on purpose.",
    city: "Feather beds, hot water and a night porter with a very long memory.",
  },
  hiring: {
    village: "A board by the well, with more nails than notices. Anyone who wants to leave the village signs here.",
    town: "Notices three deep, and people reading each other's.",
    city: "A hall with a gallery. Those looking for work stand under the sign of their trade.",
  },
  harbour: {
    village: "Six posts, four planks, and an old hand who knows every boat that ties up to them.",
    town: "Tar, gulls and bills of lading. A slate by the door says who's sailing, and where to.",
    city: "Masts as thick as a wood in winter. A clerk behind a grille writes down every one of them.",
  },
};

// People and places to visit -----------------------------------------------------------------------

interface Visit {
  id: string;
  room: string;
  faces: string[];
  /** The button, with the person's name in it. */
  label: (name: string) => string;
  says: string[];
  at?: (land: Land) => boolean;
  sizes?: Size[];
  /** Tells the party straight out how dangerous the country is. */
  warns?: true;
}
interface Land {
  ground: Ground;
  features: Look[];
}
const PEOPLE: Visit[] = [
  {
    id: "guard",
    room: "halvard",
    faces: ["guard", "captain", "knight"],
    label: (n) => `Ask ${n} at the guardhouse about the roads`,
    says: ["“You'll want to know what's out there. People always do, the day before.”"],
    warns: true,
  },
  {
    id: "mill",
    room: "odo",
    faces: ["farmer", "innkeeper"],
    label: (n) => `Visit ${n} at the mill`,
    says: ["“Mind the wheel. It took my hat last week, and gave it back in the next parish.”"],
    at: (l) => l.features.includes("mill"),
  },
  {
    id: "docks",
    room: "quill",
    faces: ["merchant", "lord"],
    label: (n) => `See ${n} at the customs shed`,
    says: ["“Tide's in at noon and trouble's in by two. Anything to declare? Everybody says no. It's a terribly honest coast.”"],
    at: (l) => l.features.includes("harbour"),
  },
  {
    id: "boats",
    room: "fenn",
    faces: ["huntsman", "hermit"],
    label: (n) => `Talk to ${n} on the quay`,
    says: ["“I've mended this boat so often there's none of the boat left in it.”"],
    at: (l) => l.features.includes("harbour") || l.features.includes("river"),
  },
  {
    id: "bees",
    room: "hett",
    faces: ["farmer", "hedge_witch"],
    label: (n) => `Visit ${n} and the bees`,
    says: ["“Talk softly. They know when somebody's lying, and they don't sting the liar. They sting me.”"],
    sizes: ["village", "town"],
  },
  {
    id: "press",
    room: "pome",
    faces: ["farmer", "barmaid"],
    label: (n) => `Try the cider with ${n}`,
    says: ["“That's last year's. The year before's is kept for funerals, and for causing them.”"],
    at: (l) => l.features.includes("orchard") || l.ground === "grassland",
  },
  { id: "graves", room: "elspeth", faces: ["hermit", "beggar"], label: (n) => `Find ${n} among the graves`, says: ["“Quiet lot, these. It's the ones who don't get buried that you hear from.”"] },
  {
    id: "bell",
    room: "peal",
    faces: ["acolyte", "sage"],
    label: (n) => `Climb the bell tower to ${n}`,
    says: ["“From up here you can see everyone who leaves. I count them. Then I count who comes back.”"],
  },
  { id: "stall", room: "moss", faces: ["halfling_cook", "merchant"], label: (n) => `Buy a bowl of stew from ${n}`, says: ["“Don't ask what's in it. I've stopped asking.”"], sizes: ["town", "city"] },
  {
    id: "gaol",
    room: "ada",
    faces: ["jailer", "guard"],
    label: (n) => `Speak to ${n} at the gaol`,
    says: ["“Eleven inside, and nine of them say they were set up. The other two are the honest ones.”"],
    sizes: ["town", "city"],
  },
  {
    id: "library",
    room: "maren",
    faces: ["sage", "apprentice"],
    label: (n) => `Ask for ${n} in the library`,
    says: ["“Every map in this room is wrong. The trick is knowing which way.”"],
    sizes: ["town", "city"],
  },
  {
    id: "coaches",
    room: "brannoc",
    faces: ["huntsman", "farmer"],
    label: (n) => `Find ${n} in the coach yard`,
    says: ["“Wheels break, horses founder, and passengers complain. I'd sooner haul turnips.”"],
    sizes: ["town", "city"],
  },
  {
    id: "theatre",
    room: "lucan",
    faces: ["minstrel", "lord"],
    label: (n) => `Call on ${n} at the playhouse`,
    says: ["“Tonight it's a tragedy. It was meant to be a comedy, but you should see the cast.”"],
    sizes: ["city"],
  },
  {
    id: "clocks",
    room: "strike",
    faces: ["alchemist", "dwarf_smith"],
    label: (n) => `Visit ${n}, the clockmaker`,
    says: ["“All of them right, and no two the same. I leave it to the customer.”"],
    sizes: ["city"],
  },
  {
    id: "post",
    room: "post",
    faces: ["merchant", "lady"],
    label: (n) => `See ${n} at the letter office`,
    says: ["“Letters go out on market day. How many arrive is another matter.”"],
    sizes: ["town", "city"],
  },
  { id: "luthier", room: "ivo", faces: ["minstrel", "elf_mage"], label: (n) => `Listen to ${n} tune a fiddle`, says: ["“It's the wood that remembers the song. I only remind it.”"] },
];
export const VISIT_KINDS = PEOPLE.map((x) => x.id);

// The country round about --------------------------------------------------------------------------

interface Spot {
  name: string;
  at: string | null;
  apart: number;
  /** "two days northeast", or nothing without a map. */
  way: string;
}
interface Country {
  zones: { zone: ZoneSpec; spot: Spot; danger: Danger; foe: string }[];
  sites: { id: string; spot: Spot; flag?: { key: string; value: string | number | boolean } }[];
  places: { spot: Spot }[];
}

const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export function wayTo(from: string, to: string): string {
  const [[x0, y0], [x1, y1]] = [centre(from), centre(to)];
  const turn = (Math.atan2(x1 - x0, y0 - y1) * 180) / Math.PI;
  return COMPASS[Math.round(((turn + 360) % 360) / 45) % 8]!;
}
const NUMBERS = ["", "a day", "two days", "three days", "four days", "five days", "six days", "a week"];
/** About four hexes of open country is a day's march. */
function journey(from: string, to: string): { apart: number; way: string } {
  const apart = hexesApart(from, to);
  if (!apart) return { apart, way: "right here" };
  const how = apart === 1 ? "a morning's walk" : apart <= 2 ? "half a day" : (NUMBERS[Math.ceil(apart / 4)] ?? "a long way");
  return { apart, way: `${how} ${wayTo(from, to)}` };
}

export function countryRound(p: Adventure, at: string | null): Country {
  const r = p.setting?.region;
  if (!r || !at) return { zones: [], sites: p.dungeons.map((d) => ({ id: d.id, spot: { name: d.name, at: null, apart: 0, way: "" } })), places: [] };
  const reach = walkable(r, at);
  // A party's own level when it first comes this way: the adventure's lowest, or the home zone's.
  const under = r.zones.find((z) => z.hexes.includes(at))?.table;
  const home = Math.max(p.party?.min_level ?? 1, under?.max_level ?? under?.min_level ?? 1);
  const nearest = (hexes: readonly string[]) => [...hexes].sort((a, b) => hexesApart(at, a) - hexesApart(at, b))[0]!;
  const by = (a: { spot: Spot }, b: { spot: Spot }) => a.spot.apart - b.spot.apart;
  const spot = (name: string, to: string): Spot => ({ name, at: to, ...journey(at, to) });
  return {
    zones: r.zones
      .filter((z) => z.chance_in_six !== 0)
      .map((zone) => {
        const t = zone.table;
        const rows = (t?.rows ?? []).filter((x) => !PEACEABLE.test(x.name));
        const foe = rows.length ? rows[rows.length - 1]!.name.toLowerCase() : "";
        return { zone, spot: spot(zoneName(zone), nearest(zone.hexes)), danger: dangerOf(t?.max_level ?? t?.min_level ?? home, home), foe };
      })
      .sort(by),
    sites: p.dungeons
      .flatMap((d) => {
        const s = p.placement?.dungeons[d.id];
        if (!s || !reach.has(s.at)) return [];
        // A dungeon that's hidden until one flag is set is revealed by hearing of it.
        const w = s.shown_when;
        const c = w?.condition_type === "flag_equals" && !w.negate ? w : null;
        // A built site's second way in has its own clue, from the site builder.
        if (c && p.dungeons.some((x) => siteBack(x.id) === c.key)) return [];
        return [{ id: d.id, spot: spot(d.name, s.at), ...(c ? { flag: { key: c.key, value: c.value } } : {}) }];
      })
      .sort(by),
    places: r.places
      .filter((x) => reach.has(x.at) && x.at !== at)
      .map((x) => ({ spot: spot(x.name, x.at) }))
      .sort(by),
  };
}

const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Old Mill" → "the Old Mill"; "The Fen" → "the Fen"; a name that needs no "the" keeps its own. */
const the = (name: string) => name.replace(/^The /, "the ");

const ZONE_TALK: Record<Danger, ((n: string, way: string, foe: string) => string)[]> = {
  quiet: [
    (n, way, foe) => `“${capital(n)}, ${way}? Nothing out there to trouble anybody with a sword${foe ? `. A few ${foe}, some years` : ""}.”`,
    (n) => `“My gran walks through ${n} to market. Takes a stick for the look of it.”`,
  ],
  uneasy: [
    (n, way, foe) => `“${capital(n)} begins ${way}. Go in company${foe ? `: there's ${foe} about` : ""}.”`,
    (n) => `“The carters won't cross ${n} after dark any more. They won't say why, either.”`,
  ],
  perilous: [
    (n, way, foe) => `“Five went into ${n} at harvest, ${way}. Two came out${foe ? `, and all they'd say was ${foe}` : ""}.”`,
    (n) => `“There's good money for a guide through ${n}, if you can find one. The last one's hat is behind the bar.”`,
  ],
  deadly: [(n, way) => `“Six went into ${n} last spring, ${way}. All veterans. One came down, and doesn't speak.”`, (n) => `“You want to see ${n}? See it from a long way off. Then come home.”`],
};
const PLAIN: Record<Danger, (n: string) => string> = {
  quiet: (n) => `${capital(n)} is quiet enough. Keep your boots dry.`,
  uneasy: (n) => `${capital(n)} is uneasy. Go armed, and don't sleep there if you can help it.`,
  perilous: (n) => `${capital(n)} is perilous. Come back when you've a few more scars.`,
  deadly: (n) => `${capital(n)} is deadly. I've stopped writing down the names.`,
};
const SITE_TALK: ((n: string, way: string) => string)[] = [
  (n, way) => `“There's lights at ${n} again${way ? `, ${way}` : ""}. Nobody's lived there in my time.”`,
  (n, way) => `“A tinker came by selling old silver. Dug it up at ${n}${way ? `, ${way} of here` : ""}, and wouldn't go back for the rest.”`,
  (n) => `“My cousin put an ear to the ground at ${n} and heard knocking. Knocked back, too, the fool.”`,
];
const PLACE_TALK: ((n: string, way: string) => string)[] = [
  (n, way) => `“If you lose your way, make for ${n}. It's ${way}, and hard to miss.”`,
  (n) => `“Drovers leave a coin at ${n} for luck. Nobody takes them. Nobody who's been back, anyway.”`,
];
const TALL_TALES: ((n: string) => string)[] = [
  (n) => `“There's a king's crown buried at ${n}. Everybody knows it, and everybody's dug.”`,
  (n) => `“You can't get lost near ${n}. The stones move to show you the road.”`,
  (n) => `“The duke's own daughter keeps a hermit's hut by ${n}. She'll marry whoever finds it.”`,
];
const GOSSIP: string[] = [
  "“The well tasted of pennies on Tuesday. On Wednesday it didn't. That's what worries me.”",
  "“They've doubled the watch and halved the pay. You work out what we've got.”",
  "“Three strangers paid in the same old coin this month, and none of them knew the others.”",
  "“The miller's dog came home without the miller's brother. Nice dog.”",
  "“Somebody's buying up rope. All of it. I don't like to think what's at the bottom.”",
];

// Building -----------------------------------------------------------------------------------------

const GROUND: Partial<Record<Terrain, Ground>> = { forest: "forest", jungle: "forest", hills: "hills", mountains: "mountains", barren: "mountains", swamp: "swamp", desert: "desert" };

/** What a settlement of this size would have about it, from the land it's on. */
export function suitedLook(p: Adventure, at: string | null, size: Size): Land {
  const r = p.setting?.region;
  const features: Look[] = [];
  let ground: Ground = "grassland";
  if (r && at) {
    const { width, height } = sizeOf(r);
    // A town stands on cleared land more often than not, so the country round it decides.
    const near = HEX_DIRS.flatMap((d) => neighbour(at, d, width, height) ?? []);
    const own = GROUND[terrainAt(r, at) ?? "clear"];
    const count = new Map<Ground, number>();
    for (const x of near) {
      const g = GROUND[terrainAt(r, x) ?? "clear"];
      if (g) count.set(g, (count.get(g) ?? 0) + 1);
    }
    const most = [...count].sort((a, b) => b[1] - a[1])[0];
    ground = own ?? (most && most[1] >= 4 ? most[0] : "grassland");
    if (near.some((x) => terrainAt(r, x) === "water")) features.push("harbour");
    else if (r.routes.some((x) => x.kind === "river" && x.path.includes(at))) features.push("river");
  }
  if (size === "village") features.push(ground === "desert" || ground === "snow" ? "market" : "mill");
  if (size === "town") features.push("market", "temple");
  if (size === "city") features.push("walls", "castle", "temple", "market");
  return { ground, features };
}

/** Everybody and everything in the module that has a name already. */
function namesIn(p: Adventure, bx: Sidecar): Set<string> {
  const spots = Object.values(bx.settlements ?? {}).flatMap((s) => Object.values(s.services ?? {}).map((x) => x?.name ?? ""));
  return new Set([...Object.values(bx.npcs ?? {}).flatMap((n) => [n.name, ...n.name.split(" ")]), ...(p.setting?.towns ?? []).map((t) => t.town.name), ...spots]);
}
/** The first of a list nobody has yet, or the first of all. */
export const unused = (list: string[], taken: Set<string>) => {
  const x = list.find((n) => !taken.has(n)) ?? list[0]!;
  taken.add(x);
  return x;
};

const UNNAMED = /^(|New (village|town|city)|The town|Town|Village|Home)$/i;

export function townAt(doc: AdventureDocument, id: string): { town: TownSpec; at: string | null } {
  const p = payloadOf(doc);
  const t = p.setting?.towns.find((x) => x.id === id);
  if (p.setting && !t) throw new Error(`There's no town "${id}" on the map.`);
  return t ? { town: t.town as unknown as TownSpec, at: t.at } : { town: p.town, at: null };
}

function describe(size: Size, land: Land, random: Random): string {
  const has = (x: Look) => land.features.includes(x);
  const lies: Record<Ground, string> = {
    grassland: "among hedged fields",
    forest: "in a clearing the trees keep trying to take back",
    hills: "in a fold of the hills, out of the wind",
    mountains: "on a shelf of rock under the peaks",
    swamp: "on stilts and causeways above the wet ground",
    desert: "round the only good well for miles",
    snow: "deep in snow, with a fire behind every shutter",
  };
  const what = {
    village: pick(["Thirty roofs and a pond", "A single street", "Two dozen cottages and one good barn"], random),
    town: pick(["Four crooked streets", "Slate roofs, a square and a great deal of noise", "A market town"], random),
    city: pick(["A thousand chimneys", "Streets above streets", "A great city"], random),
  }[size];
  const more = [
    has("harbour") && "Masts crowd the harbour, and gulls crowd the masts.",
    has("river") && "The river runs under the houses and turns most things that need turning.",
    has("walls") && "The walls have been mended with whatever was nearest.",
    has("castle") && "The castle looks down on all of it.",
    has("mill") && "The mill's sails can be seen from the next valley.",
    has("orchard") && "In autumn the whole place smells of apples.",
    has("market") && "There's always something being sold in the square.",
  ].filter((x): x is string => !!x);
  return [`${what}, ${lies[land.ground]}.`, ...shuffled(more, random).slice(0, size === "city" ? 2 : 1)].join(" ");
}

const DISTRICTS: { name: string[]; about: string; services: ServiceId[]; people: string[] }[] = [
  {
    name: ["The Market", "The Cornhill", "Pennygate"],
    about: "Awnings, scales and shouting, from dawn until the lamps are lit.",
    services: ["shop", "sell"],
    people: ["stall", "post", "guard", "clocks"],
  },
  {
    name: ["The Dockside", "The Gate Quarter", "Lanternside"],
    about: "Where the travellers wash up. The beds are cheap and the stories cheaper.",
    services: ["inn", "tavern", "hiring", "harbour"],
    people: ["docks", "boats", "coaches", "theatre"],
  },
  { name: ["Temple Hill", "The Close", "Bellsteps"], about: "A long stair, clean stone, and bells at every hour.", services: ["temple"], people: ["bell", "graves", "library", "bees"] },
  {
    name: ["The Old Town", "Hammergate", "The Coils"],
    about: "Narrow streets, old trades, and doors that open only a crack.",
    services: ["smith", "magic"],
    people: ["gaol", "luthier", "press", "mill"],
  },
];

/** A line somebody goes on speaking after: speech runs on, and telling gives way to it. */
const goOn = (line: string) => (line.endsWith("”") ? `${line.slice(0, -1)} ` : `${line} “`);

/** The errand: go and see a place, come back and say what's there. It pays, and needs no quest of its own. */
function errand(
  p: Adventure,
  town: string,
  npc: string,
  name: string,
  who: string,
  target: { spot: Spot; dungeon?: string },
  key: string,
  level: number,
  prompt: string,
): { ask: Step[]; seen: Omit<BxEvent, "id"> } | null {
  const { spot, dungeon } = target;
  const place = the(spot.name);
  let trigger: BxEvent["trigger"];
  if (dungeon) {
    const l = p.dungeons.find((d) => d.id === dungeon)?.levels[0];
    if (!l?.entrance) return null;
    trigger = { on: "cell", dungeon, level: l.number, x: l.entrance[0], y: l.entrance[1] };
  } else if (spot.at) trigger = { on: "hex", at: spot.at };
  else return null;
  const gp = 50 * level * Math.max(1, Math.ceil(spot.apart / 4));
  const xp = 50 * level;
  const set = (value: string): Step => ({ do: "flag", key, value });
  const pay = (command: Record<string, unknown> & { command_type: string }): Step => ({ do: "referee", command: { source: null, ...command } });
  const where = spot.way && spot.apart ? `, ${spot.way} of here` : "";
  return {
    ask: [
      {
        do: "if",
        when: [{ flag: key, equals: "paid" }],
        then: [{ do: "say", npc, text: `${goOn(prompt)}And thank you again for ${place}. I sleep better.”` }],
        else: [
          {
            do: "if",
            when: [{ flag: key, equals: "seen" }],
            then: [
              { do: "say", npc, text: `“You've been to ${place}, and you've come back. Sit down and tell me all of it.” When you're done there's a purse on the table, as promised.` },
              pay({ command_type: "grant_coins", character_id: "@first", coins: { pp: 0, gp, ep: 0, sp: 0, cp: 0 }, coins_dice: null, denomination: "gp" }),
              pay({ command_type: "award_xp", character_id: "@party", amount: xp }),
              set("paid"),
              { do: "journal", npc, text: `${name} paid ${gp} gp for news of ${place}.` },
            ],
            else: [
              {
                do: "if",
                when: [{ flag: key, equals: "asked" }],
                then: [{ do: "say", npc, text: `“Any news of ${place}? No?${where ? ` It's ${spot.way} of here, as it always was.` : ""} The ${gp} gp is still in the drawer.”` }],
                else: [
                  {
                    do: "ask",
                    npc,
                    text: `${goOn(prompt)}You look like people who go places. Nobody has brought me word from ${place}${where}${where && ","} since the thaw. Go and see how it stands, come back and tell me, and there's ${gp} gp in it.”`,
                    choices: [
                      {
                        label: "We'll go and look",
                        steps: [set("asked"), { do: "journal", npc, text: `${name}, ${who}, will pay ${gp} gp for news of ${place}${spot.way && spot.apart ? `, ${spot.way} of ${town}` : ""}.` }],
                      },
                      { label: "Not now", steps: [] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    seen: {
      name: `${spot.name}: seen for ${name}`,
      trigger,
      conditions: [{ flag: key, equals: "asked" }],
      steps: [set("seen"), { do: "text", text: `So this is ${place}. You look it over well enough to describe it. ${name} in ${town} is waiting for news.` }],
    },
  };
}

/** Who a traveller may meet on a road but nobody would warn of. */
const PEACEABLE = /merchant|trader|pilgrim|villager|noble|normal human|commoner|farmer|traveller|horse|mule|camel/i;

/** Build, or build again, one town. Throws, changing nothing, when there's no such town. */
export function buildSettlement(doc: AdventureDocument, bx: Sidecar, id: string, plan: TownPlan): Settlement {
  const p = payloadOf(doc);
  const { town, at } = townAt(doc, id);
  const { size } = plan;
  const random = randomFrom(plan.seed);
  const was = bx.settlements?.[id];
  // What the author added to this town outlives a rebuild: their own rumours and events aren't the builder's.
  const madeText = was?.built?.description;
  const madeRumours = new Set(was?.built?.rumours ?? []);
  const kept = (was?.rumours ?? []).filter((r) => !madeRumours.has(r.text));
  dropSettlement(bx, id);

  const taken = namesIn(p, bx);
  taken.delete(town.name);
  const land = plan.look ?? suitedLook(p, at, size);
  const coastal = land.features.includes("harbour");
  if (plan.rename || UNNAMED.test(town.name.trim())) {
    const stems = STEMS[coastal ? "coast" : land.ground];
    town.name = unused(
      shuffled(stems, random).flatMap((a) => shuffled(ENDS[coastal && random() < 0.6 ? "coast" : size], random).map((b) => a + b)),
      taken,
    );
  }
  const name = town.name;
  const text = describe(size, land, random);
  if (!town.description.trim() || town.description === madeText) town.description = text;

  const s: Settlement = { size, look: { ...land, seed: plan.seed } };
  const npcs: string[] = [];
  const events: string[] = [];
  const women = shuffled(WOMEN, random);
  const men = shuffled(MEN, random);
  const surnames = shuffled(SURNAMES, random);
  const slug = (id === HOME ? "town" : id).slice(0, 30);
  const person = (part: string, faces: string[], room?: string): [string, Npc] => {
    const preset = pick(faces, random);
    // Nobody shares a name with anybody while there are names enough; after that, no two share both.
    const firsts = FEMALE.has(preset) ? women : men;
    const fresh = (list: string[]) => list.filter((n) => !taken.has(n));
    const pairs = (a: string[], b: string[]) => a.flatMap((x) => b.map((y) => `${x} ${y}`));
    const full = [...pairs(fresh(firsts), fresh(surnames)), ...pairs(fresh(firsts), surnames), ...pairs(firsts, surnames)].find((n) => !taken.has(n)) ?? `${firsts[0]} ${surnames[0]}`;
    for (const n of [full, ...full.split(" ")]) taken.add(n);
    const key = freshId(`${slug}-${part}`, Object.keys((bx.npcs ??= {})));
    npcs.push(key);
    return [key, (bx.npcs[key] = { name: full, portrait: { preset }, ...(room ? { room } : {}) })];
  };

  // Services: osrlib's words for three of them, and the rest in the sidecar.
  const open: ServiceId[] = SERVICES[size].filter((x) => x !== "harbour");
  // A town on the water is a port, unless its author has said otherwise.
  if (coastal) {
    open.push("harbour");
    s.port ??= size === "village" ? { charter: ["boat"] } : size === "town" ? { sale: ["boat", "small"], charter: ["boat", "small"] } : { sale: ["boat", "small", "warship", "longship", "large"], charter: ["boat", "small", "large"] };
  } else delete s.port;
  const words = Object.values(OFFERED);
  town.services = [...open.flatMap((x) => OFFERED[x] ?? []), ...town.services.filter((x) => !words.includes(x))];
  const spots: Partial<Record<ServiceId, ServiceSpot>> = (s.services = {});
  for (const x of SERVICE_IDS) {
    if (!open.includes(x)) {
      if (!OFFERED[x] && x !== "smith" && x !== "harbour") spots[x] = { closed: true };
      continue;
    }
    const [keeper, who] = person(x, KEEPERS[x]);
    const family = who.name.split(" ")[1]!;
    const sign = () =>
      unused(
        shuffled(SIGNS[0], random).flatMap((a) => shuffled(SIGNS[1], random).map((b) => `The ${a} ${b}`)),
        taken,
      );
    const called: Record<ServiceId, () => string> = {
      shop: () => (size === "city" ? `${family} and Daughters` : `${family}'s Stores`),
      smith: () => `${family}'s Forge`,
      magic: () => `${family}'s Curiosities`,
      temple: () => `${size === "village" ? "Shrine" : size === "town" ? "Temple" : "High Temple"} of the ${unused(shuffled(HOLY, random), taken)}`,
      sell: () => `${family}, Gems and Coin`,
      tavern: sign,
      inn: sign,
      hiring: () => (size === "village" ? "Notice Board" : size === "town" ? "Hiring Hall" : "Hall of Trades"),
      harbour: () => (size === "village" ? "The Jetty" : size === "town" ? "Harbour Office" : "Customs House"),
    };
    spots[x] = { name: called[x](), about: ABOUT[x][size], keeper };
  }
  if (LACKS[size].length) s.lacks = [...LACKS[size]];
  if (size === "city") s.magic = { scrolls: 3, goods: [MAGIC[0]!, ...shuffled(MAGIC.slice(1), random).slice(0, 3)].map((g) => ({ ...g })) };
  if (size !== "city") s.healing = HEALING.filter(([, , level]) => level <= PRIEST[size]).map(([x]) => x as HealingId);
  s.hirelings = structuredClone(HIRELINGS[size]);

  // People to visit. Someone always knows the roads; the rest are what the place would have.
  const country = countryRound(p, at);
  const far = EARSHOT[size];
  const zones = country.zones.filter((z) => z.spot.apart <= far);
  const [visits, givers] = VISITS[size];
  const could = PEOPLE.filter((x) => (!x.at || x.at(land)) && (!x.sizes || x.sizes.includes(size)));
  let chosen: Visit[];
  if (size === "city") {
    // Two for each district, so that none is empty.
    chosen = DISTRICTS.flatMap((d) =>
      shuffled(
        could.filter((x) => d.people.includes(x.id)),
        random,
      ).slice(0, visits / DISTRICTS.length),
    );
    if (!chosen.some((x) => x.warns)) chosen[0] = could.find((x) => x.warns)!;
  } else {
    // What only some places have comes before what any place might.
    const rest = shuffled(
      could.filter((x) => !x.warns),
      random,
    ).sort((a, b) => Number(!!b.at) - Number(!!a.at));
    chosen = [could.find((x) => x.warns)!, ...rest].slice(0, visits);
  }
  const level = Math.max(1, p.party?.min_level ?? 1);
  // Errands go to the nearest places first, and never to one another town's people have asked about.
  const asked = new Set((bx.events ?? []).map((e) => e.name ?? ""));
  const targets = [...country.places.map((x) => ({ spot: x.spot })), ...country.sites.map((x) => ({ spot: x.spot, dungeon: x.id }))]
    .filter((x) => x.spot.apart <= far && ![...asked].some((n) => n.startsWith(`${x.spot.name}: seen for`)))
    .sort((a, b) => a.spot.apart - b.spot.apart);
  let left = givers;
  const order = [...chosen].sort((a, b) => Number(!!a.warns) - Number(!!b.warns));
  // In a city the errands are spread over the districts.
  const first = size === "city" ? DISTRICTS.flatMap((d) => order.find((x) => d.people.includes(x.id)) ?? []) : order;
  const asks = new Set<Visit>();
  for (const x of first) if (!x.warns && asks.size < left) asks.add(x);
  for (const x of order) if (!x.warns && asks.size < left) asks.add(x);
  bx.events ??= [];
  const put = (e: Omit<BxEvent, "id">, base: string) => {
    const key = freshId(
      base,
      bx.events!.map((x) => x.id),
    );
    bx.events!.push({ id: key, ...e });
    events.push(key);
    return key;
  };
  const byKind = new Map<string, string>();
  for (const x of chosen) {
    const [npc, who] = person(x.id, x.faces, x.room);
    const trigger: BxEvent["trigger"] = { on: "action", label: x.label(who.name), where: id === HOME ? "town" : { town: id } };
    let steps: Step[] = [{ do: "say", npc, text: x.says[0]! }];
    if (x.warns) {
      const lines = zones.slice(0, 6).map((z) => PLAIN[z.danger](the(z.spot.name)));
      steps = [{ do: "say", npc, text: lines.length ? `${x.says[0]!.slice(0, -1)} ${lines.join(" ")}”` : `${x.says[0]!.slice(0, -1)} It's quiet, as far as I've heard.”` }];
    } else if (asks.has(x) && left > 0) {
      const target = targets.shift();
      const key = `${slug}.errand.${x.id}`;
      const job = target && errand(p, name, npc, who.name, `in ${name}`, target, key, level, x.says[0]!);
      if (job) {
        left--;
        steps = job.ask;
        put(job.seen, `${slug}-${x.id}-seen`);
      }
    }
    byKind.set(x.id, put({ name: `${name}: ${who.name}`, trigger, repeatable: true, steps }, `${slug}-${x.id}`));
  }

  // Rumours: every zone in earshot once, dungeons, landmarks, a tall tale or two, and local talk.
  const rumours: Rumour[] = [];
  const talk = <T extends unknown[]>(forms: ((...a: T) => string)[], ...a: T) => pick(forms, random)(...a);
  for (const z of zones)
    rumours.push({ text: talk(ZONE_TALK[z.danger], the(z.spot.name), z.spot.apart ? `${z.spot.way} of here` : "right on the doorstep", z.foe), zone: z.zone.id, danger: z.danger });
  const most = AT_ONCE[size];
  const sites = country.sites.filter((x) => x.spot.apart <= far).slice(0, most);
  for (const x of sites) rumours.push({ text: talk(SITE_TALK, the(x.spot.name), x.spot.apart ? x.spot.way : ""), ...(x.flag ? { flag: x.flag } : {}) });
  const marks = country.places.filter((x) => x.spot.apart <= far);
  for (const x of shuffled(marks, random).slice(0, Math.ceil(most / 2))) rumours.push({ text: talk(PLACE_TALK, the(x.spot.name), x.spot.way) });
  // A tale may be false about what's there, never about how dangerous it is.
  for (const x of shuffled([...marks, ...sites], random).slice(0, Math.floor(most / 2))) rumours.push({ text: talk(TALL_TALES, the(x.spot.name)), untrue: true });
  const gossip = shuffled(GOSSIP, random);
  while (rumours.length < most + 2 && gossip.length) rumours.push({ text: gossip.pop()! });
  const said = rumours.filter((r, i) => rumours.findIndex((x) => x.text === r.text) === i);
  s.rumours = [...said, ...kept];
  s.rumours_at_once = most;

  if (size === "city") {
    s.districts = DISTRICTS.map((d, i): District => ({
      id: `d${i + 1}`,
      name: d.name[0] === "The Dockside" && !coastal ? pick(d.name.slice(1), random) : i === 1 ? d.name[0]! : pick(d.name, random),
      about: d.about,
      services: d.services.filter((x) => open.includes(x)),
      events: d.people.flatMap((x) => byKind.get(x) ?? []),
    }));
  }
  s.built = { events, npcs, description: text, rumours: said.map((r) => r.text) };
  (bx.settlements ??= {})[id] = s;
  if (p.setting) {
    const mark: MarkId = coastal ? "port" : size;
    setMark(bx, "towns", id, mark);
  }
  return s;
}
