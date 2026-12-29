// What lies on the bed of Lake Orrin: the scene where each depth begins, and the named places. Every place says
// something about what was here, and most of them show the way to something that isn't on the map yet.
import type { MarkId } from "../../../art/map-marks";
import type { SetPiece } from "../../../module/setpiece";
import type { Step } from "../../../module/sidecar";
import { ask, coins, command, flag, foes, gift, heal, note, read } from "../cinder/places";
import type { DoorId, ZoneId } from "./map";

export const known = (site: DoorId) => `${site}.known`;

/** The lakewrights cut a mark at every depth. The first time the party passes one, it says how deep it's getting. */
export const BORDERS: Record<Exclude<ZoneId, "shore">, { title: string; text: string }> = {
  shallows: {
    title: "The first mark",
    text: "A stone post stands up out of the mud with a line cut round it, and one word: PADDLE. This is as far as children were let go. Beyond it the ground is all ripples, and there are footprints on it going out. Some have claws. If this party is still finding its feet, the shore is a good place to find them.",
  },
  drop: {
    title: "The second mark",
    text: "The lake bed stops, looks over, and goes down in steps, each as high as a house. A post stands at the edge: SWIM. Weed as tall as elms leans up from below, where it used to float. Somebody has written on the post in chalk: Fourteen of us went down. I am the best climber. I am the only climber. Five years' fighting, or go home.",
  },
  deeps: {
    title: "The third mark",
    text: "The last post is twice as tall as the others, and it only says: DON'T. The mud here is black, and dries white. There is no wind. All the little streams run the same way across it, quite fast, uphill in places, toward the middle. You've gone a hundred yards before you notice that you are walking that way too. No one should come here who couldn't face a giant.",
  },
};

export interface LakePlace {
  at: string;
  name: string;
  mark: MarkId;
  about: string;
  /** How far off it can be seen, in hexes. */
  seen?: number;
  steps: Step[];
  /** What the ground is like when it comes to blows. */
  field?: SetPiece;
}

const shows = (site: DoorId, text: string): Step[] => [flag(known(site)), note(text)];

export const PLACES: LakePlace[] = [
  // The Old Shore
  {
    at: "0507",
    name: "The Measuring Stone",
    mark: "landmark",
    about: "A flat stone on the old waterline where three generations of the same family have come to write down how high the lake is.",
    steps: [
      ask("An old man sits on the stone with a ledger. The last page says HIGH, HIGH, HIGH, HIGH, and then a blot. “I'd only looked down to sharpen the pencil,” he says.", {
        "Ask what he saw": [
          read(
            "“It didn't run out. I want that understood. A thing that runs out makes a noise at the end. This went all together, down the middle, like tea. And then,” he says, and stops sharpening, “it swallowed.”",
          ),
          note("The man at the Measuring Stone says the lake didn't drain. It went down the middle, and something swallowed."),
        ],
        "Sit with him a while": [read("He shares his bread with you, and you look at where the lake was. It's a kind of view."), heal(3)],
      }),
    ],
  },
  {
    at: "0604",
    name: "Deckchair Hill",
    mark: "camp",
    about: "The best view of the lake for sixty miles. Two hundred deckchairs face it.",
    steps: [
      ask("Half the county has come up here to look at no lake. There are pies. A woman with a brass telescope is charging a penny a look, and nobody is asking for a second one.", {
        "Pay the penny": [
          read(
            "North along the shore stands a long black boathouse, with its doors open. Men are coming out of it in a line, wearing oilskins. They walk to where the water's edge used to be, and cast. They've no rods. They've not much in the way of hands.",
          ),
          ...shows("boathouse", "Through the telescope on Deckchair Hill: dead anglers going in and out of the winter boathouse, on the shore to the north."),
        ],
        "Buy a pie": [
          read("It's a fish pie. It's the last fish pie there'll be, the man says, so it's forty times the price. Then he looks at your swords and says it isn't."),
          gift("rations_standard", 2),
        ],
        "Go on": [],
      }),
    ],
  },
  {
    at: "0409",
    name: "The Herring Tree",
    mark: "landmark",
    about: "An old willow hung with fish, hundreds of them, each tied on by the tail with a neat bow.",
    steps: [
      {
        do: "who_tries",
        text: "The fish are in order of size, then of colour, then in some other order. Who tries to read it?",
        ability: "int",
        success: [
          read(
            "It's a shopping list. Whoever wrote it can't write, but knows exactly what's in the larder: so many herring, so many eels, and one row of small boots. The last bow points south, at the foot of the hills.",
          ),
          ...shows("pickled-cave", "The Herring Tree is somebody's larder list. It points to a cave at the foot of the hills to the south."),
        ],
        failure: [
          read(
            "It's fish. You've been looking at it for some time now, and it's still fish. But a wolf comes out of the reeds in a paper hat, takes down one herring by its bow, and trots off south, toward the foot of the hills.",
          ),
          ...shows("pickled-cave", "A wolf in a paper hat fetches fish from the Herring Tree. It went south, to the foot of the hills."),
        ],
      },
    ],
  },
  // The Shallows
  {
    at: "0706",
    name: "The Plank Office",
    mark: "camp",
    about: "A desk, a chair and a large umbrella, alone on a mile of mud. The sign says ORRIN DRY LAND COMPANY: YOUR PLOT AWAITS.",
    steps: [
      ask(
        "The clerk stands up when he sees you, and puts his hat on in order to take it off. “Lakeside property,” he says. He looks round. “Lake property,” he says. “I can do you a hundred acres, less puddles.”",
        {
          "Ask who runs the Company": [
            read(
              "“Mr Tull. Mr Ambrose Tull. He bought the whole lake in the spring, for nine pounds. Everybody laughed.” The clerk thinks about that. “He laughed as well. I remember thinking it was a different sort of laugh.”",
            ),
            note("Ambrose Tull of the Dry Land Company bought the bed of Lake Orrin for nine pounds, months before the lake went out."),
            ...shows("toll-pier", "The Company keeps its hired men, and its toll, on the old pier south of Highwater."),
          ],
          "Buy a very small plot": [
            read(
              "You own four feet of mud, with a fine view of the rest of the mud. He stamps the deed twice. While he's looking for his ink you see the map under it: a red line, from the pier south of the town to a thing marked WHEELS.",
            ),
            ...shows("toll-pier", "The Company's own map has the old pier south of Highwater on it, and a red line to something called WHEELS."),
          ],
          "Wish him good day": [],
        },
      ),
    ],
  },
  {
    at: "0904",
    name: "The Regatta",
    mark: "wreck",
    about: "Twenty-two racing boats lie in the mud in two neat lines. The lake went out on the third lap.",
    seen: 2,
    field: {
      ground: "swamp",
      notes: "The Regatta: racing boats lying in the mud in lanes, and a judge's table.",
      rows: [
        "mmmm..mm_____mmm....mmmmm___mm",
        "mm..-l--..mm..-l--..mmm.-l--.m",
        "m...----..mm..----..mm..----..",
        "....--O-......-X--......---X..",
        "mm..............mm............",
        "mmm.......,.......mm....r.....",
        "..@........................M..",
        ".......m........mm......r.....",
        "m...........;.........m.......",
        "....-X--......-O--......----..",
        "m...----..mm..----..mm..-O--..",
        "mm..-l--..mm..-l--..mm..-l--.m",
        "mmm....mmm__..mmm..T.mmm__.mmm",
      ],
    },
    steps: [
      ask(
        "The leading crew are still in their boat, and still rowing. They look very tired. Orcs with a handcart are working up the line behind them, taking the rowlocks. The cox leans over to you. “Are we winning?” she says.",
        {
          "See the orcs off": [
            read(
              "“Oh, well rowed!” says the cox. She points an oar to the east, where a big ship stands bolt upright in the mud with all her lamps lit. “That's the Perpetua. She was the finishing line. She's had lamps in her since last night, and she's had no crew since my gran was a girl.”",
            ),
            ...shows("perpetua", "The cox of the leading boat at the Regatta says the wreck of the Perpetua, to the east, has lamps lit in her and no crew."),
            foes("orc", 10, 90, "attacks"),
          ],
          "Tell them they've won": [
            read(
              "There is a cheer, rather a hoarse one. They ship oars, shake hands with the boat behind and all go home. The orcs, who had been waiting to see how it came out, clap politely and leave by the other way. “Mind the Perpetua,” the cox calls back. “She was the finishing line. There's somebody aboard her.”",
            ),
            ...shows("perpetua", "The crews of the Regatta have gone home. They say there's somebody aboard the wreck of the Perpetua, to the east."),
          ],
        },
      ),
    ],
  },
  {
    at: "0710",
    name: "The Bell Buoy",
    mark: "landmark",
    about: "A great iron buoy on its side, with a bell in it taller than a man.",
    steps: [
      ask(
        "It was moored here to warn the boats off something. The rope still runs away south-east across the mud, as tight as if a big fish were on it. Now and then it's tugged, and the bell says dong.",
        {
          "Follow the rope with your eyes": [
            read(
              "It ends at a church tower, a long way off, with a wet green roof. There's a person on the tower, or something with about that many arms, and it's pulling the rope and listening. Three pulls. It's ringing for a service.",
            ),
            ...shows("abbey", "The Bell Buoy's rope runs south-east to a drowned abbey. Something there is ringing for a service."),
          ],
          "Ring it back": [
            read("DONG, you say. There's a long silence. Then, a mile off to the south-east, a whole congregation says it back to you."),
            ...shows("abbey", "Somebody in a drowned abbey, south-east of the Bell Buoy, answers when it's rung."),
          ],
          "Cut the rope": [
            read("It goes off across the mud like a snake late for something. The bell doesn't ring again. You find you miss it."),
            ...shows("abbey", "The Bell Buoy's rope went away to the south-east, toward a green roof."),
          ],
        },
      ),
    ],
  },
  {
    at: "1304",
    name: "Claim Number Nine",
    mark: "camp",
    about: "A tent with a stove-pipe. Eight other claims round it have been dug, robbed and dug again.",
    steps: [
      ask(
        "A woman comes out with a pan in one hand and a crossbow in the other. She offers you the pan first. “It's eggs,” she says. “I don't want what you've got and you don't want what I've got. Sit down.”",
        {
          "Eat her eggs": [
            read(
              "“There's ogres on the hill east of here, digging. They dig like people being paid by the yard. They bring up mud, look at it, and cry. I'd leave them to it, but they've started on my side.” She gives you all the eggs she has. She must have been out here on her own a long time.",
            ),
            heal(6),
            ...shows("spoil-hill", "The woman at Claim Number Nine says ogres are digging a mine in the hill to the east, for somebody who pays by the yard."),
          ],
          "Pay her for them": [
            read("She takes the money, bites it, and gives you back half. “East hill,” she says. “Ogres. Digging. That's the change.”"),
            ...shows("spoil-hill", "Ogres are digging in the hill east of Claim Number Nine."),
          ],
        },
      ),
    ],
  },
  {
    at: "1706",
    name: "The Field of Anchors",
    mark: "landmark",
    about: "Three hundred years of lost anchors, all fallen in one place, standing up in the mud like a graveyard.",
    steps: [
      ask("Every one of them has a rope, and every rope has been cut. Not frayed. Cut, from below. Under the largest there's a sea chest.", {
        "Lift the anchor": [
          {
            do: "who_tries",
            text: "It weighs what a horse weighs. Who puts a shoulder to it?",
            ability: "str",
            success: [read("Up it comes, with a sound like a boot out of a pudding. The chest holds a captain's savings and his false teeth. You leave him the teeth."), coins(300)],
            failure: [
              read("It rises an inch, thinks better of it, and comes down on a foot. There'll be other chests."),
              command({ command_type: "damage_member", character_id: "@chosen", amount: 3 }),
            ],
          },
        ],
        "Leave it where it lies": [read("You go between them on tiptoe, for some reason, and take your hats off.")],
      }),
    ],
  },
  // The Drop
  {
    at: "0809",
    name: "The Drowned Milestone",
    mark: "landmark",
    about: "A milestone on the Old High Road, furred with weed. NETHER ORRIN 1. Somebody keeps the 1 clean.",
    steps: [
      {
        do: "text",
        title: "The Drowned Milestone",
        text: "Below the road there are chimneys, and out of the chimneys, where you'd look for smoke, comes a thin cold mist. There are lamps in the windows. A small grey boy sits on the wall. His clothes are three hundred years out of fashion, and they're dripping. “You're dry,” he says, with great sympathy. “Miss Amory says dry people can come in, if they wipe their feet.”",
      },
      note("People live in Nether Orrin, in a manner of speaking. A boy there says Miss Amory will see dry visitors."),
    ],
  },
  {
    at: "0910",
    name: "The Under Orchard",
    mark: "shrine",
    about: "Apple trees in rows, drowned in full leaf. The apples are still on them, as clear as glass.",
    steps: [
      ask("One of them comes off in your hand. You can see right through it: five pips, and a very small fish asleep.", {
        "Eat one": [read("It's like biting a cold morning. The small fish, set free, swims off through the air, a little puzzled. Everything that hurt has stopped."), heal(12)],
        "Put it back": [
          read("The branch takes it with a click. When you look round the whole row has leaned over a little, the way a dog does, to be patted."),
          command({ command_type: "award_xp", character_id: "@party", amount: 100 }),
        ],
      }),
    ],
  },
  {
    at: "1206",
    name: "The Weed Wood",
    mark: "unknown",
    about: "Weed eighty feet high, standing up out of habit. The Orrin runs through it, and something is combing it.",
    field: {
      ground: "forest",
      notes: "The Weed Wood: a stream through standing weed, with a combed path along it.",
      rows: [
        "tt.tt..rr__r..t.tt..tt.ttt.t",
        "t...r...r__r....t......t...t",
        "..t......__...........r.....",
        "...r..o..__r.....t........t.",
        "t.........__....r...........",
        "..........__.............t..",
        "..@.......__............M...",
        "...........__...r...........",
        "t....t.....__......o........",
        "...r......r__r..........t...",
        ".t.......t.__........r......",
        "t...t...rr__r..t...t......tt",
        "tt.tt.t..r__.tt..tt..tt.t.tt",
      ],
    },
    steps: [
      ask(
        "Someone has combed the weed into partings, for a mile. At the end of the last one two trolls sit back to back, doing each other's hair. Upstream, over the tops, stands a white tower with its lamp turned to the wall.",
        {
          "Compliment them": [
            read(
              "The bigger one goes dark green. They tell you all about it: it's the lake water, you can't get it now. Mother's up at the weir, east of the middle, saving what there is. “She'll have your legs,” the small one says, kindly. “But she'll like your hair.”",
            ),
            ...shows("weed-weir", "Two trolls in the Weed Wood say their mother keeps the weir, east of the middle of the lake."),
            ...shows("lamp-house", "There's a white tower upstream of the Weed Wood, with its lamp turned to the wall."),
          ],
          "Rush them": [
            ...shows("weed-weir", "The trolls in the Weed Wood came from a weir, east of the middle of the lake: their combs were cut from its timbers."),
            ...shows("lamp-house", "There's a white tower upstream of the Weed Wood, with its lamp turned to the wall."),
            foes("troll", 2, 90, "attacks"),
          ],
          "Leave them to it": [...shows("lamp-house", "There's a white tower upstream of the Weed Wood, with its lamp turned to the wall.")],
        },
      ),
    ],
  },
  {
    at: "1507",
    name: "Mr Tull's Carriage",
    mark: "ruin",
    about: "A very good carriage, up to its windows in mud. The horses have been cut loose, and have not come back.",
    steps: [
      ask("There's a speaking-tube, a cold roast chicken with one bite out of it, and a writing-case. It's locked, and it's leaking.", {
        "Open the writing-case": [
          read(
            "A letter, not sent. “Gentlemen: the lock is ours, and the bailiffs in it. I have been down to look at the plug. It is larger than the drawings. When we had opened the wheels it did not run out as I had been led to expect. It seemed to be drawn. I shall go down again, and explain to it about the lease.”",
          ),
          note("Tull opened the lakewrights' two wheels to drain the lake. He meant to go back down and explain about the lease."),
          ...shows("bailiffs-lock", "Tull's bailiffs hold the old lock, just east of where his carriage stuck."),
        ],
        "Eat the chicken": [
          read("It's off. Somebody has scratched on the plate: THE LOCK. EAST. HURRY. It isn't clear whether that's advice, or the bill."),
          ...shows("bailiffs-lock", "Somebody from Tull's carriage went to the lock, just to the east, in a hurry."),
        ],
      }),
    ],
  },
  // The Deeps
  {
    at: "1107",
    name: "The Long Table",
    mark: "unknown",
    about: "A table for forty, laid on the black mud, with silver and candles. Every glass is empty and every glass is clean.",
    steps: [
      ask(
        "The place cards are lead. MASTER LAKEWRIGHT. SECOND LAKEWRIGHT. DIVER. DIVER. DIVER'S WIDOW. At the far end stands a chair nine feet high, and its card says only: OUR GUEST. In front of that one there isn't a glass. There's a drain.",
        {
          "Fill your cup, and drink to the lakewrights": [
            read(
              "Forty glasses ring, once, without being touched. You remember something that didn't happen to you: a dry valley, wells gone to dust, and forty people with one idea between them. You can't kill a thirst. But you can stand it a drink.",
            ),
            heal(10),
            note("The lakewrights didn't build a lake. There was something under the valley that drank it dry, and they poured it a drink that would last."),
          ],
          "Pour a cup down the drain": [
            read("It's gone before it lands. Far down, something says a word. It isn't a word in any language, but you know it. Every child knows it. It's “more”."),
            note("There is something under the lake, and it said “more”."),
          ],
          "Touch nothing": [],
        },
      ),
    ],
  },
  {
    at: "1408",
    name: "The Last Puddle",
    mark: "landmark",
    about: "All that's left of Lake Orrin: a pool the size of a barn floor, with one enormous pike in it.",
    steps: [
      ask("The pike is older than the town. There are nine hooks in his lip, like medals. He looks at you out of one eye, and then he comes round and looks at you out of the other.", {
        "Ask him about the lake": [
          read(
            "“Eight mouths,” says the pike. It's a voice like a boat being dragged. “It has eight, and it only ever needed the one. The divers used to say, cut and burn, cut and burn. They said it going down. Coming up they didn't say so much.” He sinks a little. “I'd fill the place again, if I were you. But I would say that.”",
          ),
          note("The old pike says the thing under the plug has eight mouths."),
        ],
        "Give him your water": [
          read("It raises the level by about a finger. He considers you for some time. Then he spits something heavy onto the mud at your feet. It's a ring, and somebody's finger isn't in it."),
          gift("ring_of_protection"),
        ],
        "Leave him in peace": [],
      }),
    ],
  },
  {
    at: "1111",
    name: "The Divers' Rope",
    mark: "stones",
    about: "A rope lies along the mud with a lead boot tied in it every fathom. They're in pairs.",
    steps: [
      ask("Forty pairs go down toward the middle. You count thirty-one coming back.", {
        "Tidy the last pair": [
          read("You stand them side by side with the laces tucked in. It isn't much. Nobody has done it before, though."),
          command({ command_type: "award_xp", character_id: "@party", amount: 200 }),
        ],
        "Follow the rope": [
          read(
            "It splits in two. One end goes north, the other east, and each of them stops at a green bronze wheel as wide as a street, half out of the mud. Both have been turned as far as they'll go. The wrong way, by the look of the scrapes.",
          ),
          ...shows("north-wheel", "The divers' rope leads to one of the lakewrights' wheels, north-west of the middle."),
          ...shows("south-wheel", "The divers' rope leads to the lakewrights' other wheel, south-east of the middle."),
        ],
      }),
    ],
  },
];
