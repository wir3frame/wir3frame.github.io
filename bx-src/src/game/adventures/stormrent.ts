import type { Expedition } from "./expedition";
export const stormrent: Expedition = {
  id: "stormrent",
  level: 5,
  title: "Rent for the Rain",
  town: "Drymere",
  icon: "tower",
  style: "castle",
  dungeon: "The Thunder Mint",
  intro:
    "The village well contains a single damp invoice. Overhead a cloud giant is minting the monsoon into silver coins. For a modest fee the village may buy back its own rain, one cup at a time.",
  lair: "A mountain toll castle has become a mint for bottled weather. Hounds drive the furnace wheels. Ogres strike the dies, bronze servants stack the coins and a giant locks the rain in a press under the tallest lightning rod.",
  boss: ["cloud_giant", "Bailiff Bront", "A cloud giant in a powdered wig weighs a summer storm in one palm. His waistcoat pockets rumble."],
  proof: "The monsoon die",
  patron: [
    "ada",
    "Mayor Ada Flint",
    "captain",
    "the ration office",
    "We sold our last umbrella to buy the first bucket. Bring the monsoon die out of Bront’s royal press. Our smith can unstamp the rain.",
    "Go north through the gauging room or take the furnace road to the west. You’ll hear the press every time it thunders.",
    "There goes the first drop. And there goes my roof. You know, I missed that leak.",
  ],
  map: [".HJ.", "EFGI", ".BCD", "..A."],
  paths: "A-C C+B C-D C+G B-F F-E F-H F*G D+I I-G G+J H-J",
  patrol: [
    ["Mint porters", "ogre", "1d2"],
    ["Kiln dogs", "hellhound_3", "1d2"],
    ["Collectors", "hobgoblin", "1d4"],
  ],
  gossip: [
    "A draft blows the scales sideways on the striking floor. Feel along the east wall.",
    "The giant eats a dozen boiled eggs at noon. Last week one of them hatched and stole his wig.",
    "A copper wire runs all the way down the crag to the dry village pump.",
  ],
  rooms: {
    A: {
      name: "The dry moat",
      description:
        "An iron sign reads WEATHER BY APPOINTMENT. The fish on the coat of arms have little legs. A steady ticking comes from inside the wall.",
      plan: ",..P/...~/..../P..,",
    },
    B: {
      name: "Coal court",
      description:
        "The porters tip baskets of glowing coke into a trench. Each wears a little tin badge showing the number of fingers he started with.",
      plan: "X...O/.;.../...../...~./O...X",
      foes: [
        ["ogre", 2],
        ["hobgoblin", 3],
      ],
      loot: [8, "Ember opals", "potion_of_fire_resistance"],
    },
    C: {
      name: "The turnstiles",
      description:
        "Three booths sell drizzle, showers and deluges. A living statue weighs each customer on a platform of green glass. Two ogres collect the difference.",
      plan: "P..T.P/....../.~..~./T....T",
      foes: [
        ["iron_living_statue", 1],
        ["ogre", 2],
      ],
      loot: [9, "Storm turquoise"],
    },
    D: {
      name: "The hail bins",
      description: "Each barrel is packed with hailstones the size of peaches. A frightened whinny issues from a barrel labelled HAIL, ASSORTED.",
      plan: "O...O/..,../...../O...X",
      loot: [6, "Ice diamonds", undefined, "hidden"],
    },
    E: {
      name: "Kiln nine",
      description: "Iron dogs run wheels that force hot air up the chimneys. A red warning cord joins the furnace door to the cashbox.",
      plan: "H...H/.~.../...../...~./B...B",
      foes: [["hellhound_4", 3]],
      loot: [14, "Fire rubies", undefined, "trap"],
    },
    F: {
      name: "The striking floor",
      description:
        "A hill giant flattens a sheet of thunder on the central anvil. Ogres turn it between strokes. A draft stirs the balance against the east wall.",
      plan: "P....P/.N..N./..~.../....../O....X",
      foes: [
        ["hill_giant", 1],
        ["ogre", 2],
      ],
      loot: [13, "Lightning agates", "war_hammer_plus_2"],
    },
    G: {
      name: "Gauging room",
      description:
        "Brass lungs breathe in rows. Each shallow breath lifts a thousand raindrops out of the valley. The inspectors have no lungs of their own.",
      plan: "S....S/..~.../....../.~..~./T....T",
      foes: [
        ["iron_living_statue", 3],
        ["crystal_living_statue", 2],
      ],
      loot: [11, "Clear beryls"],
    },
    H: {
      name: "The chimney walk",
      description: "Great stone birds warm their feet on the flue caps. Through the arrow slits you see the whole cloud bank caught in chains.",
      plan: "P..B.P/.....~/....../..,.../B....B",
      foes: [
        ["gargoyle", 2],
        ["hellhound_3", 1],
      ],
      loot: [10, "Smoky quartz"],
    },
    I: {
      name: "Earthing chapel",
      description:
        "A copper saint stands between a copper well and an iron ledger. The saint’s hands can be swung on hinges. Lightning rattles in its teeth.",
      plan: "B.S.B/...../~...~/...../T...A",
      loot: [6, "Verdigris malachite"],
    },
    J: {
      name: "The royal press",
      description:
        "A rain cloud the size of a barn bulges between two plates of black iron. At every stroke the balcony shakes and another silver crown spins across the floor. The monsoon die gleams in the bailiff’s tray.",
      plan: "S..N..S/.P...P./~..~..~/..N.N../......./.B...B./X.....X",
      foes: [
        ["boss", 1],
        ["ogre", 1],
        ["crystal_living_statue", 1],
      ],
      loot: [23, "Deep blue diamonds", "shield_plus_2"],
    },
  },
  jobs: [
    {
      title: "Hail, little horse",
      patron: [
        "kit",
        "Kit Farrier",
        "smith",
        "the smithy",
        "A north wind foaled in my stable. The collectors filed her colt under hail. Would you check the bins?",
        "Whistle down the bung hole, low to high. Don’t kick the hoops. Startled winds turn into tornadoes.",
        "That’s him galloping on the roof. He’s already grown a whole octave.",
      ],
      boon: { reveal: "D" },
      room: "D",
      action: "Call the wind colt",
      prompt: "The barrel hops from foot to foot. Something inside whistles a descending scale.",
      choices: ["Whistle a rising scale", "Tap the hoops in time"],
      success: "The lid lifts and four little hooves scamper down the wind. A sudden gust sweeps the hail off a hidden cache of diamonds.",
      failure: "The barrel spins so fast you can see through it. Try a gentler greeting.",
    },
    {
      title: "The copper saint",
      patron: [
        "volt",
        "Engineer Volt",
        "alchemist",
        "the assay bench",
        "The saint in the earthing chapel used to power our well. Bront’s wired it to his accounts. Put the pump back on line.",
        "Copper to copper. Iron’s for counting. Don’t let the saint touch the ledger.",
        "The pump works! A little too well. There’s a trout in my tea.",
      ],
      boon: { heal: 8 },
      room: "I",
      action: "Reconnect the pump",
      prompt: "One palm is copper. The other is blackened iron. Which should touch the well?",
      choices: ["The copper palm", "The iron palm"],
      success:
        "The copper wire hums. Water jumps in the little well at the saint’s feet. Its first drink restores up to eight hit points to each of you.",
      failure: "A receipt for sixpence tumbles out of the ledger.",
    },
  ],
};
