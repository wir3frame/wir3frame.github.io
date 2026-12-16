import type { Expedition } from "./expedition";
export const honeycomb: Expedition = {
  id: "honeycomb",
  level: 3,
  title: "The Orchard Below",
  town: "Pippin End",
  icon: "cave",
  style: "cave",
  dungeon: "The Amber Galleries",
  intro:
    "The apple fair has been postponed. At noon the entire prize orchard sank twenty feet, still in perfect rows. Ants are carrying the judges’ table down a crack in the limestone, judges and all.",
  lair: "A royal colony of driver ants farms pale fungus on stolen roots. Fire beetles light the nursery, oil beetles seal the brood cells, and every trail of pulp runs toward a queen nesting in the roots of the oldest tree.",
  boss: ["driver_ant", "The Amber Mother", "An immense ant wears the bark of a hundred grafts. Workers polish the gold-coloured plates of her head."],
  proof: "The living heartwood",
  patron: [
    "pome",
    "Dame Pome",
    "lady",
    "the cider press",
    "Our hundred varieties grow on one mother tree. The queen has wrapped herself around its living heartwood. Bring me that cutting and I can start again.",
    "Two trails climb to the royal gallery. Follow either one to the white roots, then north to the tree. Keep the cutting damp.",
    "I grafted the cutting onto a wild crab apple. It flowered on the spot. Try this one. It tastes faintly of victory and very strongly of ants.",
  ],
  map: [".J.", "HIG", "E.F", "BCD", ".A."],
  paths: "A+C C-B C-D B+E E-H D-F F+G H-I G-I I-J",
  patrol: [
    ["Foragers", "fire_beetle", "1d3"],
    ["Cutters", "driver_ant", "1d2"],
    ["Wax tenders", "oil_beetle", "1d2"],
  ],
  gossip: [
    "A beetle turned over on its back makes a splendid lantern and a very poor friend.",
    "The west branch is full of judges. The east branch smells like dessert.",
    "Ants have no use for gold. Look for glints in their waste heaps. ",
  ],
  rooms: {
    A: {
      name: "The sinkhole",
      description: "A row of prize ribbons leads off into the dark. Translucent grubs are eating the ribbons in order of merit.",
      plan: ",..F/..;./..../F..,",
    },
    B: {
      name: "Root scissors",
      description: "Mandibles clip the dangling roots to one length. The ants stack bundles in the path of the beetles that light their work.",
      plan: "F....;/.,..../....../;...F,",
      foes: [
        ["driver_ant", 1],
        ["fire_beetle", 3],
      ],
      loot: [12, "Fossil resin", "potion_of_healing"],
    },
    C: {
      name: "Fork of scents",
      description: "A bitter brown line leads west. A honey-coloured trail leads east. Beetles scuttle back and forth with bright organs pulsing.",
      plan: ";...F/...../,...;/F...F",
      foes: [["fire_beetle", 5]],
      loot: [5, "Sun amber", undefined, "hidden"],
    },
    D: {
      name: "Wax vats",
      description:
        "Workers press oily black pellets into hexagonal pits to keep out groundwater. Several lumps have begun to move against the current.",
      plan: ",..O/..../;.../O..F",
      foes: [["oil_beetle", 3]],
      loot: [8, "Jet beads"],
    },
    E: {
      name: "Judging pit",
      description: "Three white rosettes rise from a mound of apple skins. Underneath, a muffled voice insists the skins are a little too tart.",
      plan: ";..;/..../T.../..../,..F",
      loot: [8, "Carnelian pips"],
    },
    F: {
      name: "The nursery",
      description:
        "Hundreds of pale grubs sway in reed cradles. A human-sized basket of hives has been sealed with wax. Cold air comes from a bore in the roof.",
      plan: "F..;/..../;.F./..../F..;",
      foes: [["driver_ant", 2]],
      loot: [11, "Milk opals", "ring_of_protection"],
    },
    G: {
      name: "The blind garden",
      description: "Caps as broad as cartwheels open in the darkness. The ants have penned giant toads here to keep flies off their crop.",
      plan: "F..F./.F.../...../;...F/F..,.",
      foes: [["toad_giant", 4]],
      loot: [10, "Violet fluorite"],
    },
    H: {
      name: "Moult heap",
      description: "A pyramid of empty ant skins trembles with each footfall. Strips of a gold chain glitter under a shell bristling with barbs.",
      plan: "%..,/..../...,/F..%",
      loot: [11, "Peridot drops", undefined, "trap"],
    },
    I: {
      name: "White roots",
      description:
        "Workers knead luminous pulp into bricks. A tunnel lined with polished apple pips runs north between roots twice the girth of a man.",
      plan: "P....P/..;;../....../.,..,./F....F",
      foes: [
        ["driver_ant", 1],
        ["tiger_beetle", 1],
      ],
      loot: [10, "Star quartz"],
    },
    J: {
      name: "Heart of the tree",
      description:
        "The ceiling is a single cross-section of the orchard. A green shoot curls up between the queen’s feet. Her guard feeds her slivers of fruit.",
      plan: "F.;.;.F/.F...F./..,.,../;.....;/...;.../P.....P",
      foes: [
        ["boss", 1],
        ["driver_ant", 2],
        ["fire_beetle", 2],
      ],
      loot: [25, "Honey diamonds", "axe_plus_1"],
    },
  },
  jobs: [
    {
      title: "Best in show",
      patron: [
        "moss",
        "Steward Moss",
        "halfling_cook",
        "the fair kitchen",
        "Find my three judges in the judging pit before they award themselves first prize for keeping still.",
        "Dig under the white ribbons. Pulling them only tightens the net under the table.",
        "They’ve awarded the ants a special prize for industry. We’ll send it by post.",
      ],
      boon: { reveal: "C" },
      room: "E",
      action: "Uncover the judges",
      prompt: "Three people are breathing through one silver whistle. The ribbons run under a net.",
      choices: ["Dig under the ribbons", "Haul up the net"],
      success:
        "The judges wriggle free and follow the scent of cider to daylight. One points out a seam of amber under the scent trails at the fork.",
      failure: "The whistle shoots out of the pit. A stern voice deducts two points.",
    },
    {
      title: "The last swarm",
      patron: [
        "hett",
        "Hett the beekeeper",
        "farmer",
        "the bee yard",
        "Ants carried my winter hives to the nursery. Can you turn the bees loose without filling the whole gallery with angry insects?",
        "Bees climb to the light. Give them daylight before you break the seal.",
        "I heard them before I saw them. Eight thousand little bells. I knew every one.",
      ],
      boon: { heal: 5 },
      room: "F",
      action: "Release the winter bees",
      prompt: "Wax plugs the hive. The bore above is covered with leaves.",
      choices: ["Clear the skylight first", "Break the seal in the dark"],
      success:
        "Sunlight falls on the comb. The swarm rises like a column of gold. A mouthful of royal jelly restores up to five hit points to each of you.",
      failure: "A warning buzz shakes your teeth. The bees need a way out first.",
    },
  ],
};
