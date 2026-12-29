// What people say in "The Day the Lake Went Out": the jobs on the way down, the brass leaves and who can
// read them, what they talk about in each town, and the three ways it can end.
import type { SitePlan } from "../../../editor/site-generator";
import type { SetPiece } from "../../../module/setpiece";
import type { Rumour } from "../../../module/sidecar";
import type { MarkId } from "../../../art/map-marks";
import type { DoorId, ZoneId } from "./map";

export const START_TEXT =
  "Lake Orrin went out on a Tuesday. At four minutes past nine it was sixty miles round and had a regatta on it. At five past, it was a hole.\n\nThat was three weeks ago. The wells in Highwater are down to mud, the streams run the wrong way, and people who went to look for the lake haven't come back. The town has clubbed together for six adventurers with a few levels behind them. “Go and find out where it's gone,” says the mayor, “and ask it to come home.”\n\nOld Pell at the Gauge House knows the lake best. Start with him.";

/** The brass leaves: four readings, each at the bottom of one depth, for a class of its own to be learnt from. */
export interface Reading {
  id: string;
  land: ZoneId;
  town: string;
  npc: string;
  label: string;
  /** Finished here, any two will do; the wheels are both wanted. */
  sites: DoorId[];
  needs: number;
  name: string;
  hello: string;
  /** Said while there's still something to bring. */
  wants: string;
  read: string[];
  /** The journal's line, and what's said ever after. */
  onward: string;
  opens: DoorId[];
  hears: ZoneId[];
}

export const READERS: Record<string, { name: string; preset: string; room: string }> = {
  pell: { name: "Old Pell", preset: "hermit", room: "maren" },
  wen: { name: "Ottoline Wen", preset: "captain", room: "fenn" },
  amory: { name: "Miss Amory", preset: "priestess", room: "reeve" },
};

export const READINGS: Reading[] = [
  {
    id: "read-1",
    land: "shore",
    town: "highwater",
    npc: "pell",
    label: "Visit Old Pell at the Gauge House",
    sites: ["toll-pier", "boathouse", "pickled-cave"],
    needs: 2,
    name: "The first reading",
    hello:
      "“Sit, sit. Not there, that's the barometer. Now. Lakes don't wander off. Somebody made this one, three hundred years back, and they called themselves the lakewrights. They wrote down how it worked on sheets of brass, and then they cut the sheets into leaves and gave every leaf to a different person. That's how you can tell they were frightened.”",
    wants:
      "“There were three leaves on this shore. One's on the old toll pier, a day south, where the Company keeps its bullies. One hung in the winter boathouse, north along the water. What was the water. And one was my own, till an ogre had it off my wall to beat time on; he went south to the hills. Bring me any two. They're cut so that two will tell you the third.”",
    read: [
      "He lays the leaves edge to edge, and breathes on them, and rubs with his sleeve. Letters come up. IT IS NOT A LAKE. IT IS A DRINK.",
      "“Oh,” says Pell. He says it quite quietly. “Oh, I've been measuring how much it had left.” Then he takes down a book from behind the barometer, and he keeps you at his table for three days, until you know everything the wrights knew about mud, and ropes, and what lives in both.",
    ],
    onward: "“Down to Tilt, by the old road. Ottoline Wen runs it, so far as anybody can. She'll know who has the leaves from the Shallows.”",
    opens: [],
    hears: ["shallows"],
  },
  {
    id: "read-2",
    land: "shallows",
    town: "tilt",
    npc: "wen",
    label: "Talk to Ottoline Wen, who runs Tilt",
    sites: ["abbey", "perpetua", "spoil-hill"],
    needs: 2,
    name: "The second reading",
    hello:
      "“Mind the step. There isn't one. I'm Wen: I had the ferry, until it had me. Forty boats sat down here together that morning, and nobody could pay to be carried home, so we've called it a village. I'll be straight with you. Some of us are hoping you don't find it. There's children here who own a field.”",
    wants:
      "“Leaves, is it? The abbey had one, on the altar: south, where the bell comes from. The captain of the Perpetua kept one over his bed, and I'm told he's still in the bed; she's stood on her end northeast of here. And the Company dug one up on Spoil Hill, right round to the northeast, and hasn't noticed. Any two. I can read wright. My gran taught me, off the ferry bell.”",
    read: [
      "She reads with one finger, like someone feeling for a splinter. TWO WHEELS FEED IT, ONE FOR EACH HAND. A SIP AT A TIME, AND IT WILL SLEEP. NEVER BOTH WHEELS. NEVER ALL AT ONCE.",
      "“Somebody's gone and opened both,” says Wen. She puts the leaves down very flat. “Right. If you're going over the edge, you'll do it properly.” It takes a week. Everyone in Tilt teaches you one thing: a knot, a word, a way of falling. You didn't know there were so many ways of falling.",
    ],
    onward: "“Follow the High Road over the Drop, to Nether Orrin. Yes, the drowned one. They're very nice. Wipe your feet, and ask for the schoolmistress.”",
    opens: [],
    hears: ["drop"],
  },
  {
    id: "read-3",
    land: "drop",
    town: "nether-orrin",
    npc: "amory",
    label: "Call on Miss Amory at the school",
    sites: ["weed-weir", "bailiffs-lock", "lamp-house"],
    needs: 2,
    name: "The third reading",
    hello:
      "“You may come in. You may drip, it's quite all right, we all do. I am Miss Amory, and I have had the school here for three hundred and eleven years. We knew what the lake was for, you see. They asked us if we'd mind. Somebody had to go on living here, to keep an eye on it, and there was a vote.”",
    wants:
      "“The upper leaves tell you what. The lower ones tell you how. A troll at the weir uses one for a soap dish: east of us, beyond the middle. The Company's bailiffs hold the lock, north of her on the same side. The third is in the lamp house, due north, with the wrights' own watchmen, who were never told that they could stop. Two will do. I taught the woman who cut them.”",
    read: [
      "She doesn't need to read it. She says it with you, like a lesson. SHUT THE WHEELS FIRST. THEN GO DOWN AND PUT IT TO BED. CUT, AND BURN WHERE YOU CUT. DO NOT LISTEN TO IT. IT ONLY KNOWS ONE WORD.",
      "“Now you'll stay behind,” she says, “all six of you.” It's the strangest fortnight of your lives. There's sword drill in the churchyard with people who fought in wars you've only seen on tapestries, and they correct your grip. On the last day everyone gets a slate with their name on it. Yours says: SHOWS PROMISE.",
    ],
    onward: "“Two wheels, on the black mud: one northwest of the middle, and one southeast. Shut them both, and come back to me. In that order, please.”",
    opens: ["north-wheel", "south-wheel"],
    hears: ["deeps"],
  },
  {
    id: "read-4",
    land: "deeps",
    town: "nether-orrin",
    npc: "amory",
    label: "Tell Miss Amory about the wheels",
    sites: ["north-wheel", "south-wheel"],
    needs: 2,
    name: "The two wheels",
    hello: "",
    wants: "“Two wheels, on the black mud: one northwest of the middle, and one southeast. Both, please. One is no better than none. One is how it learnt to wait.”",
    read: [
      "She has been sitting with her hands in her lap, listening. “It's stopped,” she says. “Can you hear? It's stopped swallowing.” Every lamp in the village burns a little higher. “So it will have noticed.”",
      "The whole of Nether Orrin walks with you as far as the third mark. They've brought you the divers' things: the good gloves, the lead charms, the lamp oil. An old man shows you the cut, and the burn after it, over and over, on a stick of rhubarb. By the time you reach the post there's nothing left that they know and you don't.",
    ],
    onward:
      "“The plug is in the very middle, where the stream goes. Eight mouths, dears. Cut and burn. And when it's asleep, one of you will have to say what happens to the lake. We've talked it over. We'll mind, whichever it is, but we shan't say.”",
    opens: ["plug"],
    hears: ["deeps"],
  },
];

export interface Job {
  site: DoorId;
  name: string;
  mark: MarkId;
  plan: Pick<SitePlan, "kind" | "size" | "seed" | "holders">;
  about: string;
  /** Who in which town asks for it. The two wheels are Miss Amory's lesson, and nobody else's job. */
  asked?: { town: string; giver: { id: string; name: string; preset: string; room: string; label: string }; title: string; offer: string; hint: string; thanks: string; gp: number };
  /** What the last room is, in place of the site builder's words, the best thing in its hoard, and who is there when the builder's choice won't do. */
  last: { name: string; description: string; prize: string; foes?: [monster: string, count: number][]; field?: SetPiece };
  /** Other rooms, by the names the site builder gives them. */
  rooms?: Record<string, [name: string, description: string]>;
  /** Said when the last room is won, over the leaf or the wheel. */
  find: string;
}

export const JOBS: Job[] = [
  // The Old Shore
  {
    site: "toll-pier",
    name: "The Toll Pier",
    mark: "fort",
    plan: { kind: "fort", size: "small", seed: 31, holders: "bandits" },
    about: "A pier with no water under it, fenced in and full of men. A board says TOLL, ONE SHILLING, ALL BOATS. There's a queue of boats. They've been there for three weeks.",
    asked: {
      town: "highwater",
      giver: { id: "dunnock", name: "Bess Dunnock", preset: "barmaid", room: "peggy", label: "Hear Bess Dunnock out about the toll" },
      title: "A Shilling a Boat",
      offer:
        "“They charge us to be on the mud. I said, it's mud. He said, it's Mr Tull's mud. They've had my boat, and Arne's, and the lifeboat. They've put the lifeboat on blocks and they're sleeping in it. I want it back. You never know.”",
      hint: "“South along the shore, a day. You can't miss it. It's the only pier with a gate on both ends.”",
      thanks: "“She's back on the slip, and I've scrubbed her out twice. Everyone keeps asking me what she's for. I say: you wait.”",
      gp: 300,
    },
    last: {
      name: "The harbourmaster's longhouse",
      description: "They've made a hall out of upturned hulls. The toll-captain sits at the far end behind a table of shillings, sorted into heaps, with a sheet of green brass for a paperweight.",
      prize: "shield_plus_1",
    },
    find: "Under the shillings lies a leaf of green brass, cut like one piece of a puzzle. The edge has been used to open bottles. Old Pell will be beside himself.",
  },
  {
    site: "boathouse",
    name: "The Winter Boathouse",
    mark: "ruin",
    plan: { kind: "ruin", size: "small", seed: 32, holders: "undead" },
    about: "A long black shed on posts, where the town hangs up its boats for the winter. Every hook has an oilskin on it. Some of the oilskins have somebody in.",
    asked: {
      town: "highwater",
      giver: { id: "prosper", name: "Father Prosper", preset: "priest", room: "linen", label: "Ask Father Prosper why the chapel's shut" },
      title: "Anglers' Rest",
      offer:
        "“We've buried ninety-four people in that lake, over the years. A decent service, a splash, and home for tea. I always said they were at peace. Well, they're up. They're in the boathouse, getting ready for the season. I've looked in the book, and there isn't a service for that.”",
      hint: "“North up the shore. Go by day. They're no slower by day, but you'll be able to see which of them are coats.”",
      thanks: "“I did all ninety-four again on dry land. It took from breakfast until dark. I'd like to think they liked the second one better.”",
      gp: 300,
    },
    last: {
      name: "The weighing room",
      description:
        "Brass scales hang from the beam, big enough for a cow. The dead have been weighing each other, and chalking up the scores. There's a prize on the shelf: a square of green metal, polished with a thumb.",
      prize: "dagger_plus_1",
    },
    rooms: {
      "Stair to nowhere": ["The slipway", "Rails run down to where the water was. Four oilskins stand at the bottom of it, facing out, with their hoods up."],
      "Cook's yard": ["The tar yard", "Pots, brushes and an upturned skiff, half black. Whoever was doing it put the lid back on the tin."],
      "Old cloister": ["The rowing hall", "Long boats hang in slings on either side, like hams. Things have been sleeping in them, on their backs, with their hands folded."],
      "Chimney room": ["The stove room", "A pot-bellied stove, a kettle, and a row of mugs with names on. Half the names are on stones up in the churchyard as well."],
      "Rain cistern": ["The bait tank", "A stone tank with a foot of black water left. The maggots have gone. Something has been at them with a fork."],
      "Coal hole": ["The net store", "Nets from floor to roof, and somebody in them, still working out how."],
      "Wine cellar": ["The lost property", "Ninety-four hats on ninety-four pegs."],
    },
    find: "The prize on the shelf is a brass leaf, covered in small deep letters. Someone has chalked beneath it: BIGGEST FISH. No one has claimed it yet.",
  },
  {
    site: "pickled-cave",
    name: "The Pickled Cave",
    mark: "cave",
    plan: { kind: "cave", size: "small", seed: 33, holders: "goblins" },
    about: "A crack in the foot of the hill, breathing out vinegar. By the door are rows and rows of jars. Things look out of them, not all of them fish.",
    asked: {
      town: "highwater",
      giver: { id: "quennell", name: "Mrs Quennell", preset: "halfling_cook", room: "pome", label: "Answer Mrs Quennell's card about the stolen vinegar" },
      title: "Eleven Barrels of Vinegar",
      offer:
        "“When the lake went, there was fish lying from here to the skyline, and who thought to pickle it? An ogre. In my vinegar. Eleven barrels! I'm not angry about the fish. I'm angry that I didn't think of it.”",
      hint: "“Foot of the hills, south. Follow your nose. When your eyes start to run, you're there.”",
      thanks: "“I've got the barrels back. I've also got four hundred jars of pickled herring that I didn't make, and do you know, it's the dill. I'd never have thought of dill.”",
      gp: 300,
    },
    last: {
      name: "The larder",
      description:
        "Jars climb the walls to the roof, and the light comes through them yellow. In the middle, on a throne of barrels, sits an ogre in an apron, with a ladle. He's beating time on a sheet of brass while four wolves in paper hats sort the herring by size.",
      prize: "war_hammer_plus_1",
    },
    find: "The thing the cook was beating is a leaf of brass, dented in the middle, with lines of tiny writing round the dents. It smells of dill, and always will.",
  },
  // The Shallows
  {
    site: "abbey",
    name: "The Abbey of Saint Brine",
    mark: "temple",
    plan: { kind: "temple", size: "middling", seed: 34, holders: "marsh" },
    about: "A green church, wet to the weathercock. The doors stand open, there's a hum of voices, and the noticeboard has been rewritten in claw marks. You can make out the times.",
    asked: {
      town: "tilt",
      giver: { id: "cobb", name: "Brother Cobb", preset: "acolyte", room: "tobin", label: "Sit down with the wet monk" },
      title: "Evensong at Saint Brine's",
      offer:
        "“I'm the last of the order. We went every year in a boat, and sang down through the water to them. I went on foot this time, and it was full. Every pew! Lizard men, and worse, and all of them knew the tune. They've learnt it from us, you see, from underneath. They think it's about being hungry.”",
      hint: "“Due south of here, past the bell buoy. Keep to the ripples: the smooth parts are deep. They're all in for evensong. They'd put a visitor in the front row. I didn't stay to ask what for.”",
      thanks: "“I sang it there last night by myself. It's got such an echo when it's dry. I never knew there was an alto part.”",
      gp: 600,
    },
    last: {
      name: "The wet altar",
      description:
        "Candles burn on everything that will hold one. The congregation turns round. On the altar, where the plate should be, they've put a sheet of brass, and in front of it, on a silver dish, one place is laid.",
      prize: "mace_plus_2",
    },
    find: "The altar plate is a brass leaf. The hymn board beside it has been changed, in claw marks, to a single number, over and over. It's eight.",
  },
  {
    site: "perpetua",
    name: "The Good Ship Perpetua",
    mark: "wreck",
    plan: { kind: "ruin", size: "middling", seed: 35, holders: "undead" },
    about: "She stands on her stern in the mud, ninety feet of ship, with lamps lit at every port. You go in by a hatch, and the walls are the floors.",
    asked: {
      town: "tilt",
      giver: { id: "marrable", name: "Lil Marrable", preset: "prisoner", room: "hett", label: "Ask the girl with the ship in a bottle" },
      title: "All Lamps Lit",
      offer:
        "“That's her, in the bottle. The Perpetua. My great-great-grandad was the captain, and he went down with her, and he was to have been married on the Sunday. The other night all the lamps came on. She's got the dinner bell going. I think he thinks he's late.”",
      hint: "“You can see her from the Regatta. Northeast. And if he asks what day it is, for pity's sake don't say Monday.”",
      thanks: "“Somebody blew the lamps out, one at a time, from the bottom up. I watched from the roof. I counted them. The last one went up and down, twice. That's ‘thank you’, in lamps.”",
      gp: 600,
    },
    last: {
      name: "The captain's cabin",
      description:
        "The bed is bolted to what is now the wall, and the captain has been standing up in it for two hundred years. He's shaved. He has on his good coat, and six of his crew are holding up his train. He looks at each of you, hoping for somebody in white.",
      prize: "sword_plus_1_flaming",
      foes: [
        ["mummy", 1],
        ["skeleton", 6],
      ],
    },
    rooms: {
      "Old cloister": [
        "The long gallery, on end",
        "It was the ship's corridor. Now it's a shaft, with cabin doors all the way up it, and you climb by the handles. One of the handles is being turned.",
      ],
      "Rain cistern": ["The water butts", "Forty casks of fresh water, two hundred years old, sealed and quite sweet. It's the first full thing you've seen in days."],
      "Roofless hall": ["The dining saloon", "The tables are bolted to the wall. The dinners aren't, and lie in a heap at the bottom, with the band."],
      "Fallen gable": ["The gun deck", "The guns have all rolled down to one end. The gunners went first, to break their fall."],
      "Chimney room": ["The galley", "The cook wrote up the menu before she went down. SATURDAY: SOUP. SUNDAY: WEDDING CAKE, IF SPARED."],
      "Stair to nowhere": ["The companionway", "A good oak staircase, sideways. Something has been sharpening its nails on the banister."],
      "Cook's yard": ["The livestock pens", "Hurdles, straw and a trough. Nobody let them out. Nobody let out the sailors who slept here, either."],
      "Coal hole": ["The brig", "Bars, a bench, and a prisoner who has been waiting to be read his rights since before there were any."],
      "Damp store": ["The hold", "Bales of white silk, for the bride. They've been unrolled. They've been wrapped round something, with care, from the feet up."],
      "Bricked arch": ["The sail locker", "Canvas, folded and stowed. The bottom sail is breathing, or else there's a draught."],
    },
    find: "Over the bed hangs a brass leaf in a frame, where another man would have a picture of his wife. He has written on the back, in pencil: Married Sunday. DV.",
  },
  {
    site: "spoil-hill",
    name: "Spoil Hill",
    mark: "mine",
    plan: { kind: "mine", size: "small", seed: 36, holders: "orcs" },
    about: "The hill is new. It's made of everything that has come out of the hole beside it. A sign says SAFETY FIRST, and someone has crossed out FIRST.",
    asked: {
      town: "tilt",
      giver: { id: "garrow", name: "Garrow Stint", preset: "dwarf_smith", room: "nell", label: "See the dwarf who's resigned" },
      title: "The Wrong Sort of Hole",
      offer:
        "“I was foreman. I said to Mr Tull: what's it for? He says, straight down until you hit bronze. I said, there's no bronze in mud. We hit bronze at forty feet. And it was warm. I put my ear to it, and I put my hat on, and I resigned. The ogres stayed. They're on piece rates.”",
      hint: "“North and east, round the edge of the Drop, and keep up on the shallow side. It's a hill where there shouldn't be one. Don't lean on the props. I know who put them in. It was ogres.”",
      thanks: "“Filled in, is it? Good. I'll sleep. I haven't, much. It was the breathing in I didn't care for. It never seemed to do the other half.”",
      gp: 600,
    },
    last: {
      name: "The bronze at the bottom",
      description:
        "The gallery ends in a curved wall of green bronze, going away into the dark on both sides like the hip of a bell. It's warm. The ogres have hung their washing on it, and their foreman, who is a troll, has hung up his hat. A loose plate lies among their dinners.",
      prize: "armour_plus_1",
    },
    find: "The loose plate is a leaf of the wrights' brass. Behind it, through the bronze, something draws one long breath in. You wait for it to breathe out. In the end you stop waiting, and leave.",
  },
  // The Drop
  {
    site: "weed-weir",
    name: "The Weed Weir",
    mark: "lair",
    plan: { kind: "lair", size: "middling", seed: 37, holders: "trolls" },
    about: "A dam of combs. There must be ten thousand, all sizes, woven with green hair as thick as rope. It's holding back the last good pond on the Drop, and something large is humming in it.",
    asked: {
      town: "nether-orrin",
      giver: { id: "hob", name: "Hob Under", preset: "farmer", room: "odo", label: "Talk to the drowned miller" },
      title: "Mother's Bathwater",
      offer:
        "“I've a watermill, and it needs water. I've been patient about that. There's a bit left, up past the middle, and she's dammed it: old Mother Tangle. For her hair. I don't ask for all of it. I'd just like to hear the wheel go round.”",
      hint: "“East of here, over the black mud or round it. I'd go round. Take fire. She won't stay down without it. None of that family ever would.”",
      thanks: "“Listen. No, listen. Clack, and clack, and clack. That's three hundred years of my life, that noise, and I'd got to thinking I'd made it up.”",
      gp: 1200,
    },
    last: {
      name: "Mother Tangle's bath",
      description:
        "Green hair goes round and round the pool like a tide. She's at the middle of it with her two daughters, and there's steam. Nobody has ever walked in on her before. Nobody, it's clear, is going to do it twice.",
      prize: "elven_cloak_and_boots",
      foes: [["troll", 3]],
    },
    find: "The soap dish is a leaf of brass. Three hundred years of suds have worn the edges round, but the letters are cut deep, and the last line is still quite clear: PUT IT TO BED.",
  },
  {
    site: "bailiffs-lock",
    name: "The Bailiffs' Lock",
    mark: "keep",
    plan: { kind: "keep", size: "middling", seed: 38, holders: "gnolls" },
    about: "A lock for ships that never had a canal. The lakewrights built it to let the divers down. A flag flies from it, saying ORRIN DRY LAND COMPANY, REGISTERED OFFICE.",
    asked: {
      town: "nether-orrin",
      giver: { id: "tamsin", name: "Reeve Tamsin", preset: "lady", room: "elspeth", label: "Read the notice nailed to the reeve" },
      title: "Notice to Quit",
      offer:
        "“Seven days to vacate, it says. He nailed it to me. I didn't like to make a fuss. I've explained that we can't vacate, we've nowhere to be dead in, and the big one with the teeth said that would be extra. They've a fort full of gnolls and worse to see it's done. I'd like it withdrawn.”",
      hint: "“North and east, on the far side, where the steps are cut. There'll be a very good carriage nearby. He isn't in it.”",
      thanks: "“We burned the deeds on the green. Tried to. It's very damp. In the end we all stood round and tutted at them.”",
      gp: 1200,
    },
    last: {
      name: "The registered office",
      description:
        "Ledgers, a map of the lake cut up into numbered squares, and a brass bell marked CLERK. The chief bailiff rises from Mr Tull's chair. He hasn't been paid since Tuesday, either, and he's been looking forward to somebody he could mention it to.",
      prize: "wand_of_paralysation",
    },
    find: "Mr Tull's desk has a brass leaf for a blotter. The diary is open beside it. MONDAY: to the wheels again. TUESDAY: to the plug, with the lease. There's nothing for Wednesday.",
  },
  {
    site: "lamp-house",
    name: "The Lamp House",
    mark: "tower",
    plan: { kind: "tower", size: "middling", seed: 39, holders: "guardians" },
    about: "A lighthouse, built to shine under water. The lamp is as big as a bull and it's still burning. Somebody has turned it round to face the wall.",
    asked: {
      town: "nether-orrin",
      giver: { id: "pip", name: "Pip, aged nine", preset: "minstrel", room: "kit", label: "Hear what the lamplighter's girl wants" },
      title: "The Night Light",
      offer:
        "“It used to shine on us at night. All green. I'm nine, I've been nine for ages, and I don't need it. It's for my little brother. The men in the tower turned it round when the water went, and they won't say why. They won't say anything. They're statues. But they turned it.”",
      hint: "“You go straight north, and you can't get lost, because it's a lighthouse. You have to be brave on the stairs. I only got as far as the third one.”",
      thanks: "“It came round last night. It went right across the ceiling. He was asleep in about a minute. I stayed awake for a bit, though, to check it was still working.”",
      gp: 1200,
    },
    last: {
      name: "The lamp room",
      description:
        "The light comes off the wall in one white sheet. The watchmen stand round it with their arms out, holding it so that nothing below can see. They've been told to let nobody by, and it was good advice when they were given it.",
      prize: "shield_plus_2",
      foes: [
        ["bone_golem", 1],
        ["crystal_living_statue", 3],
      ],
    },
    find: "The brass leaf is set in the lamp's own foot. When you turn the great lens round again its beam goes out across the mud to the middle of the lake, stops there, and shakes.",
  },
  // The Deeps
  {
    site: "north-wheel",
    name: "The North Wheel",
    mark: "dungeon",
    plan: { kind: "temple", size: "middling", seed: 40, holders: "guardians" },
    about: "A hall of green bronze, half out of the mud, with a wheel set in its roof as wide as a street. Over the door, in the wrights' small neat hand: PLEASE SHUT AFTER USE.",
    last: {
      name: "The north sluice",
      description:
        "The spokes come down through the ceiling to a capstan with places for forty hands. The guardians have hold of it. They're trying to turn it back. Three hundred years of orders are pulling them one way, and Mr Tull's crowbar, jammed in the gear, the other.",
      prize: "staff_of_striking",
      foes: [
        ["bone_golem", 1],
        ["iron_living_statue", 3],
      ],
    },
    rooms: {
      "The porch": ["The gatehouse", "A desk, a visitors' book and two stone porters. The last name in the book is A. TULL. Under REASON FOR VISIT he has put: OWNER."],
      "The nave": ["The great main", "A pipe you could drive a coach through, cut open down one side for the look of it. A slow wind goes along it, inward."],
      "Chapel of keys": ["The valve room", "Four hundred little bronze taps on the wall, each with a label. THE MILL POND. THE DUCK POND. MRS ABBOTT'S WELL. All are open."],
      "Chapel of lamps": ["The gauge room", "Glass tubes, from floor to ceiling, marked off in fathoms. They're all at the bottom, and quivering."],
      "Chapel of the drowned": ["The settling tank", "Silt to the knee, fine as flour. There are three hundred years of sinking things in it, and one that has got up."],
      "Chapel of names": ["The duty roster", "Who was to mind the wheel, and when. It runs for two hundred years, and then it says: SOMEBODY OUGHT TO."],
      Sacristy: ["The oil room", "Cans with long spouts. Somebody has kept this wheel oiled for three hundred years, and it wasn't anybody living."],
    },
    find: "The crowbar comes out with a clang. All of you put your backs into it, and what's left of the guardians does too. Round it goes, and round, and shuts. Under your feet something that has been swallowing for three weeks chokes.",
  },
  {
    site: "south-wheel",
    name: "The South Wheel",
    mark: "fort",
    plan: { kind: "fort", size: "middling", seed: 41, holders: "giants" },
    about:
      "A stockade of ships' ribs round a wheel as wide as a street. Giants go in and out with buckets, all sorts of giants. They're bringing back what they can find, a little at a time. They seem to be paying something.",
    last: {
      name: "The south sluice",
      description:
        "The giants pour out their buckets one by one, and the wheel's well takes each of them without a sound. The chief looks at you, and then into the well, and then at you again. You can watch him have the idea. There's a great deal of water in a person.",
      prize: "armour_plus_2",
    },
    find: "With the giants gone you can hear it: a voice coming up the well, very soft, very reasonable, saying the same word again and again. It takes all of you and a mast to turn the wheel. The voice stops halfway through the word.",
  },
];

/** The last place of all. */
export const PLUG: Omit<Job, "asked" | "find"> = {
  site: "plug",
  name: "The Plug",
  mark: "unknown",
  plan: { kind: "dungeon", size: "middling", seed: 26, holders: "marsh" },
  about:
    "A bronze disc as big as a market square, with a ring in it that would moor a cathedral. It's been moved: only by the width of a door. The stream runs up to the gap, over the edge, and makes no sound going down. Beside it, side by side, are a gentleman's hat, a gentleman's shoes, and a lease.",
  last: {
    name: "Where the lake went",
    description:
      "A long hall, dry as a bone, with eight pillars, and at the foot of every pillar a bronze basin, licked thin. It lies in the middle and fills the place. It has eight long necks, and it has woken with every one of them parched. One of the heads is wearing Mr Tull's spectacles. Toads sit in the basins, hoping. Eight heads turn and look at you, and see water.",
    prize: "ring_of_regeneration",
    field: {
      notes: "Where the lake went: eight pillars, one for every head, and the divers' broken chains in the middle.",
      rows: ["##########", "#%.P..P.%#", "#........#", "#P..~~..P#", "#...~~...#", "#...M....#", "#..~..~..#", "#P......P#", "#........#", "#.P....P.#", "#...@....#", "##########"],
    },
  },
  rooms: {
    "Tally room": [
      "The divers' roll",
      "Forty names, cut in the wall. After thirty-one of them it says HOME. After nine it doesn't say anything. Fat pale toads sit along the ledge underneath, like people waiting for a coach.",
    ],
    "Dining hall": [
      "The hall of cups",
      "Cups, bowls, buckets, a christening font. Everything that ever held water in this valley ended up here, and it has all been licked. Some of the licking is still going on.",
    ],
    Guardroom: [
      "The first basin",
      "A bronze bowl twenty feet across. It was the first drink they ever stood it. Toads have packed themselves into it, shoulder to shoulder, in case somebody does it again.",
    ],
    "Broken stores": ["The oil store", "Lamp oil in jars, for burning where you've cut. The jars are full. They never got the chance to use these."],
    Bunkroom: ["The coat room", "Forty pegs, for forty divers' coats. Nine coats are still here, and a very expensive umbrella."],
    "Hall of niches": [
      "The hall of taps",
      "Every wall is taps: brass ones, wooden ones, a gold one. All are turned full on, and all of them are dry. Crocodiles lie under them with their mouths open.",
    ],
    "Painted room": [
      "The lower chapel",
      "The abbey's lost hymn books, stacked for seats. The lizard men got this far, and they've been singing to it through the floor. It's a lullaby. They have it backwards.",
    ],
    "Iron cages": ["The diving bells", "Three bells of iron and glass, on hooks. In the last there's a cold cup of tea and a pair of reading glasses, folded."],
    "Well room": ["The mooring", "Eight chains, each as thick as a horse, and at the end of every one an empty collar."],
    "Cracked vault": ["The throat", "The stone goes into rings here, one inside another, and it's smooth. It's been swallowed through. You keep to the middle, and don't touch the sides."],
    "Gallery of masks": [
      "The bedside",
      "A stool, and a book of lullabies the size of a door. So this is how they did it: somebody used to sit here, and sing. A lease has been left on the stool. It's been read, and one corner has been bitten.",
    ],
  },
};
export const ENDING = {
  ask: "It goes down like a tide, a neck at a time, and lies there with its eight chins on the stone. It isn't dead. You can't kill a thirst. It opens one eye, and it says its one word, quite politely this time. The wheels are yours, and the whole river Orrin is waiting behind them. What shall the lake be?",
  choices: [
    {
      id: "full",
      label: "Fill it to the brim, as it was",
      text: [
        "You open the north wheel by one notch, and no more. Far away the streams stop, and think, and turn round. It takes the lake eleven days to come home. In Nether Orrin they stand out on the green with their faces turned up, and Miss Amory lets the school out early.",
        "In Tilt they've had time to load up, and they're watching the water climb the hill and saying goodbye to their fields. It comes over the doorsteps. And all forty houses, being boats, get up. By evening Ottoline Wen has the only village on the lake that can go and see its relations. And the Regatta starts again from the third lap.",
      ],
      note: "Lake Orrin is full again. Tilt floats, Nether Orrin is comfortably drowned, and under it all something is having a very long drink.",
    },
    {
      id: "half",
      label: "Fill it as far as the first mark",
      text: [
        "It takes all night to work out, on the back of Mr Tull's lease. In the end you open each wheel by half a notch, on alternate days, and somebody will have to sit and mind them, for ever. Brother Cobb puts his hand up. He says he's been looking for something with regular hours.",
        "The water comes as far as PADDLE, and stops. Below it, Nether Orrin draws its curtains and lights its lamps. Above it, Tilt has a beach, and forty fields, and a fishing fleet, once they've got the crops out of the hulls. Highwater is a mile from the shore now, and is furious. Then someone thinks of charging for donkeys.",
      ],
      note: "Lake Orrin has come back as far as the first mark. Everybody got half of what they wanted, and it's holding.",
    },
    {
      id: "dry",
      label: "Send the river straight down to it, and keep the land dry",
      text: [
        "You turn the Orrin down the well, the whole river, for good. It'll sleep as sound on that as on a lake. By spring there's barley as far as the second mark. The children of Tilt grow up thinking that a floor ought to slope.",
        "And one evening the lamps go out in Nether Orrin, all together. They come up the High Road two by two, with their hats on, dripping. Highwater has got the kettles on. Miss Amory stops at the top, by the quay, and looks at the wheat where her lake was. “Well,” she says. “It's a very good view.” She has the school open again by Monday. The register is rather long.",
      ],
      note: "The lake bed stays dry and the river sleeps below it. Nether Orrin has moved up to Highwater, and the school there has a new mistress.",
    },
  ],
  over: "That night you're given the best room in every inn in Highwater, all eleven, one after another. No one will let you pay for a drink.",
};

type Told = Omit<Rumour, "danger" | "zone"> & { zone?: ZoneId };
const until = (key: string) => [{ flag: key, set: true as const, not: true }];
const shows = (site: DoorId) => ({ key: `${site}.known`, value: true as const });
/** A rumour that names a land gets its word for danger from the levels (see source.ts), so none can be wrong about that. */
export const RUMOURS: Record<string, Told[]> = {
  highwater: [
    { zone: "shore", text: "“Stick to the shore and you'll meet nothing worse than wolves and orcs. I never thought I'd say that in a cheerful voice.”" },
    { zone: "shallows", text: "“My lad walked out past the first mark to look for his boat. He found it. There was a family of ogres in it, and they'd put up curtains.”" },
    { zone: "drop", text: "“There's a road down there. My gran always said so. You could see it on a still day, going along the bottom, with nobody on it. Then you'd look again.”" },
    { zone: "deeps", text: "“Nobody's come back from the middle. We had a surveyor go, with a long chain. We've got the chain. It's been sucked clean.”" },
    {
      text: "“There's lights in the winter boathouse, and somebody singing the one about the pike. We buried the man who used to sing that.”",
      when: until("boathouse.done"),
      flag: shows("boathouse"),
    },
    { text: "“You smell that? Vinegar. When the wind's south it comes right off the hills. I've gone off chips.”", when: until("pickled-cave.done"), flag: shows("pickled-cave") },
    { text: "“They want a shilling off me at the pier, to leave my boat where it fell down.”", when: until("toll-pier.done"), flag: shows("toll-pier") },
    { text: "“It'll have been the moon. The moon does tides, doesn't it? Well, it's done a big one.”", untrue: true },
    { text: "“The eleven inns had a meeting. They're going to say it was always a valley.”" },
  ],
  tilt: [
    { zone: "shallows", text: "“You get to know the mud. Ripples is good, shiny is bad, and if it's got a hat on it, go round.”" },
    { zone: "drop", text: "“We'd a rope down the Drop, for the goats. Something's been climbing up it. It hasn't taken any goats. It's plaited them.”" },
    { zone: "deeps", text: "“Put a cup of water on the ground here, and it leans. Go on, try it. It leans toward the middle.”" },
    { zone: "shore", text: "“Go up to the shore, if you want a rest. The worst thing up there is the mayor.”" },
    {
      text: "“That ship's lamps are lit again, over by the Regatta. We had a lad row out to look. He'd forgotten there's no water. He was that frightened, he rowed all the way home.”",
      when: until("perpetua.done"),
      flag: shows("perpetua"),
    },
    { text: "“The bell rings for evensong down at the abbey, and I find I've got my hat on, and I'm at the door. I'm not even religious.”", when: until("abbey.done"), flag: shows("abbey") },
    { text: "“Spoil Hill's getting taller. It was a hole last week.”", when: until("spoil-hill.done"), flag: shows("spoil-hill") },
    { text: "“If the lake comes back we'll all be drowned in our beds. It stands to reason.” “We live in boats, Harold.” “I'm only saying.”", untrue: true },
  ],
  "nether-orrin": [
    { zone: "drop", text: "“We've had such weather since the lake went. Weather! I'd forgotten. It gets in everywhere.”" },
    { zone: "deeps", text: "“One doesn't go to the middle. It isn't rude, it's just that it can't tell a guest from a glass.”" },
    { zone: "shallows", text: "“You dry folk have put a village in the sky. I can see the bottoms of all your boats. They want scraping.”" },
    { zone: "shore", text: "“My sister moved up to the shore, for her health. That was in the old king's time. I don't suppose you've met her?”" },
    { text: "“Mother Tangle has the pond by the weir. She was a Nether girl, you know, on her father's side.”", when: until("weed-weir.done"), flag: shows("weed-weir") },
    {
      text: "“Mr Tull's bailiffs are in the divers' lock. He raised his hat to me when he went by. He was going the wrong way, but he'd very nice manners.”",
      when: until("bailiffs-lock.done"),
      flag: shows("bailiffs-lock"),
    },
    { text: "“They've turned the lamp round. I haven't slept since. I don't sleep in any case, but I used to enjoy not doing it.”", when: until("lamp-house.done"), flag: shows("lamp-house") },
    { text: "“It's quite simple. If everyone just holds their breath, it'll all come back.”", untrue: true },
  ],
};
