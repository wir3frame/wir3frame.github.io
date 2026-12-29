// The Vale of Fernhallow: a small world to walk while the hex map is being built (WILDERNESS-PLAN W1).
// Two towns, a road, a river, a trail, two landmarks, woods and a fen to get lost in, one dungeon on the
// chart and a cave that isn't. It isn't one of the adventures BX offers its players: the title screen
// installs it only when the address ends in `?test=hexvale`.
//
// Creatures wander its three zones, in numbers a first-level party can face or flee, and a button on
// Fernhallow's hex brings on each kind of meeting at once (W2). `quiet` leaves the wanderers out, for
// tests that only walk.
import type { AdventureDocument } from "../../engine/api";
import type { HexDirection, LevelSpec, Setting, Terrain, ZoneSpec } from "../../engine/bxapi";
import { blankAdventure, blankDungeon, payloadOf } from "../../editor/model";
import { HEX_DIRS, hexAt, neighbour } from "../../hex/geometry";
import { battleground, PLACES } from "../../module/battleground";
import { emptySidecar } from "../../module/bxmod";
import type { Choice, Sidecar } from "../../module/sidecar";
import { cache, draw, enc, wandering } from "./dungeon-kit";

export const HEXVALE_NAME = "The Vale of Fernhallow (map test)";

const LEGEND: Record<string, Terrain> = { g: "grassland", c: "clear", s: "settled", f: "forest", h: "hills", m: "mountains", w: "swamp", b: "barren", "~": "water" };
const ROWS = ["mmmhfffhhmmm", "mhhfffgghhmm", "hhfffggcghhm", "fffgssgccghb", "ffgsssgcffg~", "gfggsggfffg~", "wwggggcffgs~", "wwwggccggss~", "wwwwgg~~~~~~"];
const WIDTH = ROWS[0]!.length;
const HEIGHT = ROWS.length;

/** A path from a hex, by the ways it takes. */
function path(from: string, ...ways: HexDirection[]): [string, string, ...string[]] {
  const out = [from];
  for (const d of ways) {
    const next = neighbour(out.at(-1)!, d, WIDTH, HEIGHT);
    if (!next) throw new Error(`The path from ${from} leaves the map.`);
    out.push(next);
  }
  return out as [string, string, ...string[]];
}

/** Who wanders where: hexes by terrain, chances in six a day, and a d6 of meetings. */
const ZONES: { id: string; label: string; on: string; chance: number; rows: Parameters<typeof wandering>[2] }[] = [
  {
    id: "vale",
    label: "The open vale",
    on: "gsc",
    chance: 2,
    rows: [
      ["Pilgrims", "acolyte", "1d4"],
      ["Merchants", "trader", "1d4"],
      ["Gnomes", "gnome", "1d6"],
      ["Bandits", "bandit", "1d6"],
      ["Goblins", "goblin", "1d6"],
      ["Wolves", "normal_wolf", "1d3"],
    ],
  },
  {
    id: "wilds",
    label: "Woods and heights",
    on: "fhmb",
    chance: 3,
    rows: [
      ["Wolves", "normal_wolf", "1d3"],
      ["Goblins", "goblin", "1d6"],
      ["Orcs", "orc", "1d4"],
      ["Boars", "boar", "1d2"],
      ["Pixies", "pixie", "1d4"],
      ["Kobolds", "kobold", "2d4"],
    ],
  },
  {
    id: "fen",
    label: "The Sallow Fen",
    on: "w",
    chance: 4,
    rows: [
      ["Giant toads", "toad_giant", "1d2"],
      ["Stirges", "stirge", "1d6"],
      ["Lizard men", "lizard_man", "1d2"],
      ["Kobolds", "kobold", "2d4"],
      ["Bandits", "bandit", "1d6"],
      ["Giant toads", "toad_giant", "1d2"],
    ],
  },
];

/** One button's worth of trouble: these creatures, this far off, in this mood. */
const meet = (label: string, template_id: string, count_fixed: number, distance_feet: number, stance: string | null, more: Record<string, unknown> = {}): Choice => ({
  label,
  steps: [{ do: "referee", command: { command_type: "spawn_monsters", template_id, count_fixed, distance_feet, ...(stance ? { stance } : {}), aware: true, party_aware: true, ...more } }],
});

/** The Salt Road over the Sallow, and the mill beside it: the bank shelves enough to wade beside the arches. */
const MILL_BRIDGE = [
  't..t......""..rwwwwwwr....t...t..t..',
  '..........""..rwwwwww......t........',
  '....WWWWW.....rwwwwwwrr........""...',
  '....W,,,W......wwwwwwr........."""t.',
  "....W,,,......r_wwwww...............",
  "....WW.WW..cc.._wwwwwr....hhhhhhh...",
  "...........cc.._wwww_.....huuuuuh...",
  "..y........o..r__ww__......uuuuuh...",
  "..............r______r...o.......f..",
  ":::::::::::::::||||||:::::::::::::::",
  ":::@:::::::::::||||||::::::M::::::::",
  ":::::::::::::::||||||:::::::::::::::",
  "...o..........r______r..............",
  "..............r__ww__r....o.........",
  "....ff........._wwww_r........t.....",
  ".t..f....t....r_wwwwwrr......t......",
  "..............rwwwwwwr............t.",
  '.......t......rwwwwwwr....""........',
  't.............rwwwwwwr..."""...t....',
  '..t.......""..rwwwwwwr............t.',
  '.....t...""...rwwwwwwr..t..........t',
];
/** The drovers' ring of stones, open to the south, with their fire and what they left. */
const DROVERS_CAMP = [
  '......""..........................o..',
  '.t...."""........................."".',
  '........................t........."""',
  "...........WWWWWWW...................",
  ".........WW,......WW.................",
  "........W,...ee.....W......o.........",
  ".......W.....ee.......=..............",
  ".......W...........=.................",
  ".......W..=....k..............f......",
  "...........=.......=........M.ff.....",
  ".....................................",
  ".........................t...........",
  ".......@.............................",
  ".....................................",
  "......................cc.............",
  "......................cc......o......",
  "..........O.O........................",
  "...........O......yy.................",
  '..................yy...........""....',
  '...o..........................""""...',
  '..........................t....""....',
  "......t..............................",
  "..t...............o..............t...",
];

export function buildHexvale(opts: { quiet?: boolean } = {}): { doc: AdventureDocument; bx: Sidecar } {
  const doc = blankAdventure(HEXVALE_NAME);
  // The map came with osrlib 3, in its seventh schema.
  Object.assign(doc, { schema_version: 7, engine_version: "4.0.0" });
  const p = payloadOf(doc);
  p.description = "A small country for trying out travel on the hex map: a village, a port, the road between them, and what lies off it.";
  p.party = { min_level: 1, max_level: 3, min_size: 1, max_size: 6 };

  const tor = blankDungeon("tor-cellars", "The Tor Cellars");
  tor.description = "The cellars of a watch-house that stood under Crow Tor until its roof fell in.";
  const hole = blankDungeon("eel-hole", "The Eel Hole");
  hole.description = "A dry cave on an island in the Sallow Fen.";
  p.dungeons = [tor, hole];
  const bx = emptySidecar(HEXVALE_NAME);
  bx.levels = { "tor-cellars:1": { wallset: "grey-stone" }, "eel-hole:1": { wallset: "cave" } };

  const cellars: LevelSpec = tor.levels[0]!;
  cellars.name = "The cellars";
  cellars.description = "Stone steps lead down out of the wind, into the smell of old barrels.";
  draw(
    cellars,
    ["........", ".BBB....", ".BBB....", ".BBB.CC.", "..#..CC.", "..####..", "..#.....", ".AAA....", ".AAA....", "........"],
    {
      A: { id: "steps", name: "Foot of the steps", description: "Daylight falls down the broken stair. Somebody has swept the floor, and not long ago." },
      B: { id: "store", name: "Barrel store", description: "Burst barrels line the walls. A nest of rags fills the far corner.", encounter: enc([["kobold", 4]], { lair: true, seen: true }) },
      C: {
        id: "locker",
        name: "The watch's locker",
        description: "A cold little room with a stone shelf.",
        features: [cache("strongbox", "An iron strongbox, with the watch's pay still in it.", { coins: { gp: 180, sp: 60 } })],
      },
    },
    [
      [2, 6, "south", "open"],
      [2, 4, "north", "door"],
      [5, 5, "north", "door"],
    ],
    bx.levels["tor-cellars:1"]!,
  );
  cellars.entrance = [2, 8];
  cellars.wandering = { ...cellars.wandering, enabled: false };

  const cave: LevelSpec = hole.levels[0]!;
  cave.name = "The Eel Hole";
  cave.description = "The cave is dry, and somebody once lived in it.";
  draw(
    cave,
    [".......", ".AA#BB.", ".AA.BB.", "......."],
    {
      A: { id: "mouth", name: "Cave mouth", description: "Reeds hang over the way in. The ashes of a fire lie in a ring of stones." },
      B: {
        id: "bed",
        name: "The hermit's bed",
        description: "A bed of dry reeds, and a clay pot with a lid.",
        features: [cache("pot", "A clay pot, full of old silver.", { coins: { sp: 400, gp: 40 } })],
      },
    },
    [
      [3, 1, "west", "open"],
      [3, 1, "east", "open"],
    ],
    bx.levels["eel-hole:1"]!,
  );
  cave.entrance = [1, 1];
  cave.wandering = { ...cave.wandering, enabled: false };

  const dry: string[] = [];
  ROWS.forEach((row, y) => [...row].forEach((c, x) => LEGEND[c] !== "water" && dry.push(hexAt(x + 1, y + 1))));
  const zones: ZoneSpec[] = opts.quiet
    ? [{ id: "quiet", hexes: dry as [string, ...string[]], chance_in_six: 0, table: null }]
    : ZONES.map((z) => ({
        id: z.id,
        hexes: dry.filter((at) => z.on.includes(ROWS[Number(at.slice(2)) - 1]![Number(at.slice(0, 2)) - 1]!)) as [string, ...string[]],
        chance_in_six: z.chance,
        table: wandering(z.id, z.label, z.rows)!.table,
      }));
  const road = path("0505", "southeast", "southeast", "southeast", "southeast", "southeast", "southeast");
  const trail = path("0505", "northwest", "northwest", "northwest");
  const river = path("0902", "southwest", "south", "southwest", "south", "south", "south", "south");
  const home = ["0505", ...HEX_DIRS.map((d) => neighbour("0505", d, WIDTH, HEIGHT)!)];
  const { travel_turns: _, ...town } = p.town;
  p.setting = {
    id: "fernhallow-vale",
    name: "The Vale of Fernhallow",
    region: {
      rows: ROWS as [string, ...string[]],
      legend: LEGEND,
      routes: [
        { kind: "road", name: "The Salt Road", path: road },
        { kind: "trail", name: "The Watch Path", path: trail },
        { kind: "river", name: "The Sallow", path: river },
      ],
      places: [
        { at: "0302", name: "Crow Tor", description: "A finger of bare rock, black with crows. It can be seen from half the vale.", referee_notes: "", landmark_range: 4 },
        { at: "1108", name: "Saltmere Light", description: "", referee_notes: "", landmark_range: 3 },
        { at: "0706", name: "Mill Bridge", description: "Three stone arches carry the Salt Road over the Sallow. The mill beside it has lost its wheel.", referee_notes: "", landmark_range: null },
        { at: "0407", name: "The Leaning Stones", description: "Nine stones lean together on a low rise, like old men sharing a secret.", referee_notes: "", landmark_range: 1 },
        { at: "0903", name: "Drovers' Camp", description: "A ring of blackened stones and a wall against the wind. Drovers sleep here in summer.", referee_notes: "", landmark_range: null },
      ],
      zones,
      charted: [...new Set([...home, ...road, ...trail])],
    },
    towns: [
      {
        id: "fernhallow",
        at: "0505",
        town: { ...town, name: "Fernhallow", description: "Forty thatched houses round a duck pond, where the Salt Road begins. The Watch Path climbs away to the northwest." },
      },
      {
        id: "saltmere",
        at: "1108",
        town: { ...town, name: "Saltmere", description: "A fishing port under a white lighthouse. Nets dry on every wall, and gulls walk the streets as if they owned them." },
      },
    ] as unknown as Setting["towns"],
    monsters: [],
    dawn_hour: 6,
    dusk_hour: 18,
  };
  p.placement = {
    town: "fernhallow",
    dungeons: { "tor-cellars": { at: trail.at(-1)!, charted: true, shown_when: null }, "eel-hole": { at: "0208", charted: false, shown_when: null } },
    flags: {},
    guided_when: [],
  };

  bx.title = { subtitle: "Two towns, a road, and the country off it", credits: "A test world for BX's hex map.", icon: "mountain" };
  bx.start_text =
    "Fernhallow is behind you as soon as you like. The Salt Road runs southeast to Saltmere, a long day's walk. The Watch Path climbs northwest to a ruin under Crow Tor. Past those, nobody has drawn you a map.";
  bx.world = {
    towns: { fernhallow: "village", saltmere: "port" },
    sites: { "tor-cellars": "ruin", "eel-hole": "cave" },
    places: { "Crow Tor": "landmark", "Mill Bridge": "bridge", "The Leaning Stones": "stones", "Drovers' Camp": "camp" },
    battlefields: {
      "place:Mill Bridge": { ground: "clear", rows: MILL_BRIDGE, notes: "The road over the Sallow, with the mill on the west bank." },
      "place:Drovers' Camp": { ground: "grassland", rows: DROVERS_CAMP, notes: "The wall keeps the wind off, and an ambush in." },
      ...Object.fromEntries(PLACES.map((x) => [`event:${x.id}`, battleground(x.place, "hexvale", 18)])),
    },
  };
  bx.rumours = [
    { text: "“There's a dry cave out in the Sallow Fen, southwest of here. Old Wat lived there till the eels got him. Or the damp.”" },
    { text: "“Keep the Tor in sight and you can't go wrong. It's the ones who cut through the woods in a fog that we never see again.”" },
  ];
  bx.npcs = { marn: { name: "Goodwife Marn", portrait: { preset: "farmer" } }, pell: { name: "Pell the lightkeeper", portrait: { preset: "hermit" } } };
  bx.events = [
    {
      id: "trouble",
      name: "Trouble on demand",
      trigger: { on: "action", label: "Look for trouble (map test)", where: { hex: "0505" } },
      repeatable: true,
      steps: [
        {
          do: "ask",
          text: "This button is here to try out meetings in the open. Who does the party see?",
          choices: [
            meet("Pilgrims, friendly", "acolyte", 3, 300, "friendly"),
            meet("Goblins, unsure of the party", "goblin", 4, 360, "uncertain"),
            meet("Wolves, hunting", "normal_wolf", 5, 420, "hostile"),
            meet("Bandits who haven't seen the party", "bandit", 4, 330, "hostile", { aware: false }),
            meet("Orcs, attacking from far off", "orc", 4, 540, "attacks"),
            meet("One goblin, attacking from far off", "goblin", 1, 480, "attacks"),
            { label: "Nobody", steps: [] },
          ],
        },
      ],
    },
    {
      id: "grounds",
      name: "Any battlefield on demand",
      trigger: { on: "action", label: "Try a battlefield (map test)", where: { hex: "0505" } },
      repeatable: true,
      steps: [
        {
          do: "ask",
          text: "This button is here to try out battlefields. Six goblins wait on each. Where is the fight?",
          choices: PLACES.map((x) => {
            const fight = meet(x.name, "goblin", 6, 90, "attacks");
            return { ...fight, steps: [{ do: "battlefield" as const, field: x.id }, ...fight.steps] };
          }),
        },
      ],
    },
    {
      id: "marn",
      name: "Goodwife Marn at the pond",
      trigger: { on: "action", label: "Talk to Goodwife Marn at the pond", where: { town: "fernhallow" } },
      repeatable: true,
      steps: [{ do: "say", npc: "marn", text: "“Going far? Eat first, and sleep dry. Four hexes of good road is a day's walk for anybody carrying a mail coat, and the woods are slower.”" }],
    },
    {
      id: "pell",
      name: "Pell at the lighthouse",
      trigger: { on: "action", label: "Climb to the lighthouse", where: { town: "saltmere" } },
      repeatable: true,
      steps: [{ do: "say", npc: "pell", text: "“On a clear day you'll see my light from three hexes off. Walk toward it and you'll not stray.”" }],
    },
    {
      id: "saltmere-arrival",
      name: "First sight of Saltmere",
      trigger: { on: "town", town: "saltmere" },
      steps: [{ do: "text", title: "Saltmere", text: "The road drops through the last of the fields, and there is the sea, all at once, and wider than you remembered." }],
    },
    {
      id: "stones",
      name: "The Leaning Stones",
      trigger: { on: "hex", at: "0407" },
      steps: [
        {
          do: "ask",
          text: "The wind drops as you come up to the stones. In the quiet you can hear them humming, very low, like a hive in winter.",
          choices: [
            {
              label: "Listen",
              steps: [
                { do: "text", text: "There's a tune in it. For the rest of the day none of you can stop whistling it." },
                { do: "journal", text: "The Leaning Stones hum. There's a tune in it." },
              ],
            },
            { label: "Leave them be", steps: [] },
          ],
        },
      ],
    },
    {
      id: "fen",
      name: "Into the Sallow Fen",
      trigger: { on: "hex", at: "0308" },
      steps: [{ do: "text", title: "The Sallow Fen", text: "The path, such as it was, gives up. Ahead there are only reeds and black water, and the reeds are taller than you are." }],
    },
  ];
  return { doc, bx };
}
