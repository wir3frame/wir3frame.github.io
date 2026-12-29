// What lies along the way on "The Road to Mount Cinder" (WILDERNESS-PLAN W7): the scene at each zone's border,
// which says how bad it is in there before the party is deep in it, and the named places on the hexes.
import type { MarkId } from "../../../art/map-marks";
import type { Port } from "../../../module/settlement";
import type { Condition, Step } from "../../../module/sidecar";
import type { ZoneId } from "./map";

export const flag = (key: string): Step => ({ do: "flag", key, value: true });
export const has = (key: string): Condition => ({ flag: key, set: true });
export const lacks = (key: string): Condition => ({ flag: key, set: true, not: true });
export const say = (npc: string, text: string): Step => ({ do: "say", npc, text });
export const note = (text: string, npc?: string): Step => ({ do: "journal", text, ...(npc ? { npc } : {}) });
export const read = (text: string): Step => ({ do: "text", text });
export const ask = (text: string, choices: Record<string, Step[]>, npc?: string): Step => ({
  do: "ask",
  text,
  ...(npc ? { npc } : {}),
  choices: Object.entries(choices).map(([label, steps]) => ({ label, steps })),
});
export const command = (c: Record<string, unknown> & { command_type: string }): Step => ({ do: "referee", command: { source: null, ...c } });
export const coins = (gp: number): Step => command({ command_type: "grant_coins", character_id: "@first", coins: { pp: 0, gp, ep: 0, sp: 0, cp: 0 }, coins_dice: null });
export const xp = (amount: number): Step => command({ command_type: "award_xp", character_id: "@party", amount });
export const heal = (amount: number): Step => command({ command_type: "heal_member", character_id: "@party", amount });
export const gift = (item_id: string, quantity = 1): Step => command({ command_type: "grant_item", character_id: "@first", item_id, quantity, spell_ids: [] });
export const foes = (template_id: string, count_fixed: number, distance_feet: number, stance: string): Step =>
  command({ command_type: "spawn_monsters", template_id, count_fixed, distance_feet, stance, aware: true, party_aware: true });

/** The first time the party sets foot in a zone, wherever that is. */
export const BORDERS: Record<Exclude<ZoneId, "hearthlands">, { title: string; text: string; scene?: string }> = {
  thornwood: {
    title: "The Thornwood",
    text: "The fields stop at a ditch, and the trees begin on the other side of it, all at once. Somebody has nailed a row of boots along the first trunks, small ones and large ones, a dozen pairs. Under them, in careful letters: NOT AFTER DARK. NOT ALONE. NOT WITHOUT A YEAR OR TWO OF FIGHTING BEHIND YOU.",
  },
  downs: {
    title: "The Barrow Downs",
    text: "The land goes up into the wind. A burnt wagon lies across the ditch with its shafts in the air, and nobody has come for the load, which was wool, and is still good. Beyond it the green mounds stand in rows. A line of prints comes down from the nearest one, bare feet, very old bones in them. They go as far as the wagon, and back.",
  },
  rimefang: {
    title: "The Rimefang",
    text: "A single footprint fills the way ahead from edge to edge, frozen as hard as iron. It has five toes. You could bury a horse in it, and by the look of the snow in the heel, somebody has. Past it the mountains go up white, and up, and one of the clouds on them is the wrong shape and is going the wrong way.",
  },
  marches: {
    title: "The Varnholt Marches",
    text: "Seventeen helmets stand on stakes, in a row, all facing you. They are good helmets: knights' and captains', and one a duke's. Somebody comes and polishes them. On the last stake there is no helmet, only a small card, neatly written, that says: RESERVED.",
  },
  cinder: {
    title: "Mount Cinder",
    text: "The birds stop first. Then the grass does. Ash comes down like the start of snow, warm on the back of the hand, and under your boots the ground is humming one low note that never takes a breath. A stone post stands here with six names cut into it, and AND COMPANY, and a date two hundred years gone. Somebody has added underneath, with a knife: more than once.",
  },
  isles: {
    title: "The Gull Isles",
    text: "The beach is black, and somebody has walked on it since the tide: a great many bare feet, all in step, coming up out of the sea and not going back. The gulls stay in the air. Whoever is comfortable here isn't anybody you'd care to share a fire with. This is no shore for people on their first adventure.",
  },
  gulf: {
    title: "The Gulf",
    text: "The land goes down behind you a good deal faster than you'd like. There's a mast sticking up out of the shallows, and then another, and the crew touch their caps to each. “Company,” says the man at the tiller, “comes in two sorts out here. The sort with sails wants your purse. The other sort isn't interested in your purse.”",
  },
  deep: {
    title: "The Long Deep",
    text: "The gulls turn back. They do it all together, along a line you can't see, as if they'd come to a fence. Something passes under the keel that takes a slow count of twenty to go by, and doesn't so much as rock the ship. Nobody says anything about it. If you haven't slain a dragon yet, this would be a good time to go about.",
  },
  coast: {
    title: "The Gull Coast",
    text: "Salt on the wind, and gulls saying what gulls say. A gibbet stands where the turf ends, for a lookout as much as for a warning. The man in it has a tin sign round his neck: PIRATE. SOME OF THEM CAN'T READ, says the smaller writing, SO TELL THEM.",
  },
};

/** What the two ports have at the quay. Nothing sails until the wreckers under the cliffs are put out. */
export const HARBOURS: Record<string, Port> = {
  gullhaven: {
    sale: ["boat", "small", "warship"],
    charter: ["boat", "small", "large"],
    opens_when: [has("singing-cave.done")],
    sealed: "“Four ships since midsummer,” the harbourmistress says, “every one of them steering by a lamp under the cliffs that had no business there. Nothing leaves this quay till it's put out. Come and see me about it, if you've a mind.”",
  },
  cinderwharf: {
    charter: ["boat", "small"],
    opens_when: [has("singing-cave.done")],
    sealed: "Two ships lie at the jetty with their sails off. There's a card nailed up: NO SAILINGS UNTIL THE LIGHTS UNDER THE CLIFFS ARE OUT. BY ORDER, GULLHAVEN.",
  },
};

/** What waits out on the water. */
export const SEA_SIGHTS: { id: string; name: string; at: string[]; steps: Step[] }[] = [
  {
    id: "wreckage",
    name: "The barrel",
    at: ["0616", "0716"],
    steps: [
      ask("A barrel goes by, low in the water, with a hand sticking out of the bunghole. The hand is waving.", {
        "Fish it out": [
          read("Inside is the purser of the Patient Anna, very thin and very polite. He's been in there since the spring. He has kept a log. “East island,” he says. “Sir Bellamy's. He owes me for the passage, and for the barrel.”"),
          note("The purser of the Patient Anna says Sir Bellamy went ashore on the eastern of the Gull Isles."),
          flag("bellamy.known"),
          xp(100),
        ],
        "Wave back": [read("The hand gives a sort of shrug, and goes on its way.")],
      }),
    ],
  },
  {
    id: "deep",
    name: "No bottom",
    at: ["0721", "0821", "0921", "1021", "1121", "1221"],
    steps: [read("The lead goes down, and the line after it, all of it, and the man holding the end looks at the end. The water has changed colour. It isn't blue any more. It isn't really any colour you'd ask for.")],
  },
];

export interface Place {
  at: string;
  name: string;
  mark: MarkId;
  about: string;
  /** How far off it can be seen, in hexes. */
  seen?: number;
  steps: Step[];
}

export const PLACES: Place[] = [
  // The Hearthlands
  {
    at: "1210",
    name: "The Hanging Milestone",
    mark: "landmark",
    about: "A milestone chained between two posts, swinging a little. Every road in the country is on it.",
    steps: [
      {
        do: "text",
        title: "The Hanging Milestone",
        text: "The stone turns on its chains, and each side has a word on it, cut by somebody who had walked there. WEST, SILTWICK: TWO DAYS, KEEP TO THE ROAD. NORTH, PIPPIN END: ONE DAY, KEEP YOUR SWORD LOOSE. EAST, DRYMERE: THREE DAYS, DON'T. SOUTH, THE MOUNTAIN. There is nothing under the last one but a deep scratch, where the chisel slipped or was dropped.",
      },
      flag("heard.thornwood"),
      flag("heard.downs"),
      flag("heard.marches"),
      flag("heard.cinder"),
      note("The Hanging Milestone names the four roads: west to Siltwick, north to Pippin End, east to Drymere. South says only THE MOUNTAIN."),
    ],
  },
  {
    at: "1008",
    name: "Shepherd's Rest",
    mark: "camp",
    about: "A stone hut with half a roof, where the Kingsroad starts to climb. Whoever sleeps here cuts wood for the next one.",
    steps: [
      ask("There is dry wood stacked by the hearth, a pan, and half a cheese under a bowl. A slate on the wall says: TAKE SOME, LEAVE SOME.", {
        "Eat, and cut wood for the next one": [read("It's a very good cheese. When you go, the stack is a foot higher than you found it, and everybody's feet have stopped hurting."), heal(4)],
        "Take the cheese and go": [gift("rations_standard", 2), read("It's a very good cheese. Nobody enjoys it as much as they thought they would.")],
        "Leave it be": [],
      }),
    ],
  },
  {
    at: "1409",
    name: "The Burnt Mill",
    mark: "ruin",
    about: "Four black walls and a millstone, beside the Marcher Road. It burned the night the wardstones went.",
    steps: [
      ask("The miller's cat sits on the millstone and watches you with deep suspicion. Something in the ashes behind it catches the light.", {
        "Look in the ashes": [
          {
            do: "who_tries",
            text: "The floor is burned through in places. Who picks a way across it?",
            ability: "dex",
            success: [read("It's the mill's strongbox, burst with the heat. The coins have run together at the edges, but silver's silver."), coins(60)],
            failure: [read("A board goes. It's only the cellar, and only up to the thigh, but the cat laughs. Cats can.")],
          },
        ],
        "Share your dinner with the cat": [
          read("The cat considers this, eats all of it, and walks beside you for a mile. Then it stops at nothing you can see, looks east along the road, and won't go a step further."),
        ],
        "Go on": [],
      }),
    ],
  },
  {
    at: "1012",
    name: "The Scarecrow Court",
    mark: "stones",
    about: "Eleven scarecrows round a flat stone, in a field nobody has ploughed in years.",
    steps: [
      {
        do: "text",
        title: "The Scarecrow Court",
        text: "Ten of them sit in a half circle. The eleventh stands in the middle with its straw hands tied. It wears a goblin's cap. As you watch, a crow lands on its shoulder, says something in its ear, and flies off south.",
      },
      note("Ten scarecrows are trying an eleventh, who wears a goblin's cap. A crow flew south from there, to the low hills by the Ferrow."),
      flag("cackling-holes.known"),
    ],
  },
  {
    at: "1313",
    name: "The Toll Oak",
    mark: "landmark",
    about: "An oak as wide as a cottage, with a slot in the bark at the height of a rider's hand.",
    steps: [
      ask("TOLL, says the board. PAY WHAT YOU LIKE. The slot is worn smooth. Down in the dark something shifts, like a very large animal getting comfortable on a heap of money.", {
        "Pay the tree a coin": [
          {
            do: "text",
            text: "The coin falls for much longer than the tree is tall. Then a voice, extremely old, says: “Thank you. The third one is always the trap.” It won't say any more, however many coins you try.",
          },
        ],
        "Put a hand in": [read("Something licks it."), read("Nobody is hurt. Nobody wants to talk about it, either.")],
        "Go by": [],
      }),
    ],
  },
  {
    at: "1512",
    name: "The Wagon Graveyard",
    mark: "camp",
    about: "Two dozen wagons on their sides in the long grass, with the wheels taken off. The Iron Teeth have been here.",
    steps: [
      ask("Most of the wagons are empty. Under the last one there's a boy of about ten with a kitchen knife, who has clearly been there for days.", {
        "Give him food, and tell him the way home": [
          read(
            "He eats standing up, with the knife in his other hand. “They went up the lane,” he says, when it's gone. “There's a dozen by the gate, and they change at sundown. I counted.” He sets off for the Crossing at a run, and he doesn't look back once.",
          ),
          xp(25),
          note("A boy at the Wagon Graveyard says a dozen of the Iron Teeth keep the gate of Blackspur, and change the watch at sundown."),
        ],
        "Leave him to it": [read("When you look back there's nobody under the wagon at all.")],
      }),
    ],
  },
  // The Thornwood
  {
    at: "0610",
    name: "The Charcoal Clearing",
    mark: "camp",
    about: "Cold charcoal mounds beside the Mill Road. The burners' huts stand open, with supper still on one table.",
    steps: [
      {
        do: "text",
        title: "The Charcoal Clearing",
        text: "Six bowls, six spoons, and the stew gone green. Nobody took the spoons, and they're good spoons. By the door the mud is full of prints like a big dog's, if a big dog walked on two legs. They go south and east, off the road, and something was dragged behind them.",
      },
      { do: "if", when: [lacks("wynn.freed")], then: [note("The charcoal burners were taken from their clearing by something that walks like a dog on two legs. The trail leads into the wood.")] },
    ],
  },
  {
    at: "0608",
    name: "The Listening Oak",
    mark: "shrine",
    about: "The Woodward's Path goes round it, twice, for no reason anybody can give.",
    steps: [
      ask("The trunk has an ear in it. Not something like an ear: an ear, as big as a cartwheel, with moss in it. The wood goes very quiet, the way a room does when somebody is about to speak.", {
        "Tell it a secret": [
          read("Whatever it was, you feel lighter for having said it. A nut drops at your feet. Inside, folded very small, is somebody else's secret, and it's about a drain."),
          flag("blind-tower.back"),
          note("The Listening Oak gave up a secret: a drain comes out behind a thorn bush, below the Blind Watchtower."),
        ],
        "Ask it one": [read("“What?” says the oak.")],
        "Go round it, twice": [read("It's surprising how much better that feels.")],
      }),
    ],
  },
  {
    at: "0509",
    name: "The Green Chapel",
    mark: "shrine",
    about: "A chapel with no walls and no roof, only nine beeches where the pillars should be.",
    steps: [
      ask("The leaves make a ceiling and the light comes through it green. There's an altar, with a cup, and the cup is full.", {
        Drink: [read("It's rainwater, and it's cold, and it tastes of the first day of a holiday."), heal(8)],
        "Leave an offering": [read("In the morning, though you've gone miles and nobody followed, there's a sprig of green in every buttonhole."), xp(20)],
        "Walk on quietly": [],
      }),
    ],
  },
  {
    at: "0709",
    name: "Gnoll Gallows",
    mark: "unknown",
    about: "A dead ash hung with bones on strings. They knock together when there's no wind.",
    steps: [
      {
        do: "if",
        when: [has("ward2.set")],
        then: [read("Somebody has cut the strings, and buried what was on them. There are fresh flowers at the foot of the ash.")],
        else: [
          ask("Five gnolls lie asleep under the tree in a heap, the way dogs do. One of them has a charcoal burner's hat on.", {
            "Go by on tiptoe": [
              read("A twig cracks. An ear turns. The five of you, or six, or however many you are, stand on one leg each for the longest minute of your lives, and the ear lies down again."),
              xp(30),
            ],
            "Attack while they're down": [foes("gnoll", 5, 60, "attacks")],
          }),
        ],
      },
    ],
  },
  {
    at: "0808",
    name: "The Foxfire Pools",
    mark: "landmark",
    about: "Still black pools that glow at the edges after dark. Nobody fishes here, though there are fish.",
    steps: [
      ask("A lantern bobs on the far side, and a kind voice says: “This way! Mind the edge! This way, dears!” There is no edge on the side you're on.", {
        "Follow the lantern": [
          {
            do: "who_tries",
            text: "The ground gives. Somebody has to work it out, and quickly.",
            ability: "wis",
            success: [read("You stop with one foot over deep water. The lantern goes out with a rude noise. Where it was there's a drowned man's purse on a branch."), coins(45)],
            failure: [read("It's very cold, and there are things in it that nibble. You get everyone out."), command({ command_type: "damage_member", character_id: "@chosen", amount: 3 })],
          },
        ],
        "Say good evening, and go the other way": [read("“Well, really,” says the voice.")],
      }),
    ],
  },
  // The Barrow Downs
  {
    at: "0806",
    name: "The White Horse",
    mark: "landmark",
    about: "A horse cut into the chalk, two hundred feet from nose to tail. It can be seen from half the downs.",
    seen: 4,
    steps: [
      ask("Close to, it's only a path with no grass on it. An old woman is weeding the eye. “It wants doing every seven years,” she says, “or it goes off.”", {
        "Help her weed": [
          read(
            "It takes the rest of the morning. “There,” she says. “He'll know you now.” She's right, though it's a long time before you notice: from that day no horse on any road will ever shy from you.",
          ),
          xp(40),
          heal(4),
        ],
        "Ask her about the barrows": [
          {
            do: "text",
            text: "“Kings in the big one, thieves in the small ones, and lately I can't tell which is up and about. If you go in, go in with silver, and go in with someone who can pray.”",
          },
        ],
        "Go on": [],
      }),
    ],
  },
  {
    at: "0704",
    name: "The Kings' Row",
    mark: "barrow",
    about: "Nine green mounds in a line. The doors of eight are stopped with stone.",
    steps: [
      {
        do: "if",
        when: [has("ward3.set")],
        then: [read("Nine mounds, nine doors, nine good stones across them. Larks go up from the tops. It's only a hill again.")],
        else: [
          ask("The ninth door is open, and the dark inside it is moving about. It's empty of kings, but not of the people who were buried to look after them.", {
            "Put the dead back in their beds": [foes("skeleton", 8, 90, "attacks")],
            "Roll the stone across": [
              {
                do: "who_tries",
                text: "It took four men to open it. Who puts a shoulder to it?",
                ability: "str",
                success: [read("It grinds home. Something on the other side knocks, once, politely, and then gives up."), xp(75)],
                failure: [read("It won't shift. On the other side, something has started to help you push. You leave.")],
              },
            ],
            "Walk away, not fast": [],
          }),
        ],
      },
    ],
  },
  {
    at: "0907",
    name: "The Windfall Wall",
    mark: "bridge",
    about: "A dry stone wall along the Kingsroad, with apples set out on top of it, a yard apart, for a mile.",
    steps: [
      read(
        "There is nobody to pay, and no box. At the end of the mile a small sign says: THEY WERE ONLY GOING TO FALL. A little further on, another: IF YOU ARE THE GENTLEMAN WHO TOOK THE LOT, WE KNOW YOUR MOTHER.",
      ),
      gift("rations_standard", 3),
    ],
  },
  {
    at: "0902",
    name: "The Standing Men",
    mark: "stones",
    about: "Thirteen tall stones on the northern edge of the downs, looking at the mountains.",
    steps: [
      {
        do: "text",
        title: "The Standing Men",
        text: "They were set here to watch the Rimefang, says the tale, by people who had good reason. Twelve look north. The thirteenth has turned round. Its lichen is on the wrong side, so it was done lately, and it's facing the way you came.",
      },
      flag("heard.rimefang"),
      note("The Standing Men watch the Rimefang from the edge of the downs. One of them has turned its back on it."),
    ],
  },
  // The Rimefang
  {
    at: "1206",
    name: "The Cairn of Names",
    mark: "stones",
    about: "A cairn as tall as a house beside the Pass Road. Each stone has a name scratched on it.",
    steps: [
      ask(
        "There is a bucket of blank stones, and a nail on a string. The custom is to scratch your own name on one before you go up, and take it off the pile when you come down. It's a very big pile.",
        {
          "Leave your names": [flag("cairn.names"), read("It feels like a promise, and also like tempting something. The guide who minds the bucket nods. “I'll keep them near the top,” he says.")],
          "Leave no names": [read("The guide who minds the bucket shrugs. “Some don't,” he says. “We put one up for them after.”")],
        },
      ),
    ],
  },
  {
    at: "1403",
    name: "The Frozen Bell",
    mark: "shrine",
    about: "A church bell, half sunk in the ice of the Snow Path. There was never a church here.",
    steps: [
      ask("The rope is stiff with frost. High up and a long way off, blue ice hangs over the path in shelves.", {
        "Ring it": [
          {
            do: "random",
            chance_in_six: 3,
            success: [
              read(
                "One note, so deep that you feel it in your teeth. High on the mountain a shelf of ice lets go, and falls, and falls, into the next valley. A great many small dark shapes run out from under where it was. They won't be troubling you.",
              ),
              xp(100),
            ],
            failure: [read("One note, so deep that you feel it in your teeth. Something answers it."), foes("dire_wolf", 4, 240, "hostile")],
          },
        ],
        "Leave it silent": [read("You're a hundred yards on before you notice that you're all walking on tiptoe.")],
      }),
    ],
  },
  {
    at: "1605",
    name: "The Giant's Chair",
    mark: "landmark",
    about: "A seat with arms and a back, cut out of a whole crag. It looks out over the Marches, and can be seen from most of them.",
    seen: 4,
    steps: [
      {
        do: "text",
        title: "The Giant's Chair",
        text: "The seat is polished, and still warm. There's a tankard the size of a rain barrel by the arm, and a half-knitted sock you could sleep two in. From here you can see the whole of the way ahead: the white walls of Drymere, the black tooth of Varnholt, and a smudge in the south that never moves. That's not a cloud.",
      },
      flag("heard.marches"),
      flag("heard.cinder"),
      note("From the Giant's Chair the party saw Drymere, Castle Varnholt, and the smoke of Mount Cinder."),
    ],
  },
  {
    at: "1202",
    name: "The Blue Tarn",
    mark: "landmark",
    about: "A round lake of perfectly clear ice. There's a table laid for eight on the bottom of it.",
    steps: [
      ask("Eight chairs, eight places, and candles, forty feet down. The candles are lit. A hand's breadth under the ice, right by your boot, there's a silver spoon.", {
        "Chip it out": [
          {
            do: "who_tries",
            text: "It wants a light touch. Who tries?",
            ability: "dex",
            success: [read("It comes free, and it's beautiful, and worth a great deal. Down below, one of the candles goes out."), coins(250)],
            failure: [read("The crack runs all the way across the lake with a sound like a whip. You're off the ice before it's finished.")],
          },
        ],
        "Leave it where it belongs": [read("As you go, the light under the ice rises a little, the way it does when a host turns up the lamp for a guest."), heal(10)],
      }),
    ],
  },
  {
    at: "1801",
    name: "The Wyrm's Rib",
    mark: "unknown",
    about: "A single white rib stands up out of the scree, as tall as a ship's mast.",
    steps: [
      {
        do: "text",
        title: "The Wyrm's Rib",
        text: "Climbers have carved their initials as high as they dared. The bone has been gnawed, though, much higher than that, and from the marks the thing that gnawed it was the same size, and had the same teeth. White dragons don't bury their dead. This one was hungry.",
      },
      flag("heard.rimefang"),
      note("There were two white dragons on the Rimefang once. The one that's left ate the other."),
    ],
  },
  // The Varnholt Marches
  {
    at: "1809",
    name: "The Last Inn",
    mark: "ruin",
    about: "An inn on the Marcher Road with its shutters nailed up from the inside.",
    steps: [
      ask(
        "A slot opens in the door. “We're shut,” says a voice. “We've been shut since the new lord came to Varnholt. You want to know why? He charges a toll, and it's a finger, and he's stopped caring whose.”",
        {
          "Ask what's further on": [
            read(
              "“Castle, on the crag. You'll be seen. South of it's all bog, and there's worse than bog in it. If you've not killed anything bigger than a house, go home. If you have, go anyway: it's Drymere they're good to, not us.” The slot shuts.",
            ),
            note("The keeper of the Last Inn says the road goes right under Castle Varnholt, and that anyone on it will be seen."),
          ],
          "Pass some food through the slot": [
            read("There's a silence. Then something comes back out: a little bottle, wrapped in a page of an old guest book. “It was my husband's,” says the voice. “He never got to it.”"),
            gift("potion_of_healing"),
          ],
          "Go on": [],
        },
      ),
    ],
  },
  {
    at: "2008",
    name: "The Dry Fountain",
    mark: "landmark",
    about: "A marble fountain in the middle of nowhere, built for travellers. Its fish have been dead some time.",
    steps: [
      {
        do: "text",
        title: "The Dry Fountain",
        text: "A brass plate says it was given by the grateful people of Drymere, and that it has never failed. Under it a newer plate, stamped rather than engraved, says it will be restored to service on receipt of arrears. It's signed with a cloud.",
      },
      {
        do: "if",
        when: [has("stormrent.charter.done")],
        then: [read("And as you read it, the pipe coughs. It coughs again. Then there's water, a cold rope of it, up over your heads, and everybody gets wet and nobody minds."), heal(12)],
      },
    ],
  },
  {
    at: "1911",
    name: "The Drowned Road",
    mark: "ford",
    about: "The Ash Road goes under water here for half a mile. White posts mark where it ought to be.",
    steps: [
      ask("Every tenth post has a bell on it. You're halfway over when you hear one ringing that you haven't reached yet. The water is moving, in a line, toward you.", {
        "Stand and fight on the road": [foes("large_crocodile", 3, 90, "attacks")],
        "Run for the far side": [
          {
            do: "who_tries",
            text: "Who calls the way from post to post?",
            ability: "int",
            success: [read("Left, left, straight on, jump. You come up out of the water like corks. Behind you the bell stops, and something sighs."), xp(150)],
            failure: [read("It was right, not left."), foes("large_crocodile", 3, 30, "attacks")],
          },
        ],
      }),
    ],
  },
  {
    at: "2306",
    name: "The Glass Dune",
    mark: "landmark",
    about: "A whole dune, struck by so much lightning that it's one piece. It sings at noon.",
    steps: [
      ask("Deep in the glass there are shapes: a camel, a tent, and a man looking up. A crack runs down one side, wide enough for an arm, and there's something gold at the end of it.", {
        "Reach in": [
          {
            do: "who_tries",
            text: "The edges are as sharp as razors. Whose arm?",
            ability: "dex",
            success: [read("A bracelet, very fine, still fastened. You put your sleeve down and nobody asks how you got it off."), coins(400)],
            failure: [read("You keep the arm. You don't keep all of the sleeve, or all of what was in it."), command({ command_type: "damage_member", character_id: "@chosen", amount: 6 })],
          },
        ],
        "Listen to it sing": [{ do: "text", text: "It's one note at first. Then you begin to make out that it's a word, said very slowly, by the man who is looking up. It has about a year to go." }],
        "Go round": [],
      }),
    ],
  },
  {
    at: "2112",
    name: "The Leech-Gatherer's Hut",
    mark: "shrine",
    about: "A hut on stilts, over water nobody else will wade in. Its owner is out, or in, and doesn't mind which.",
    steps: [
      ask("“Sit,” says the leech-gatherer, without turning round. “You've come about the temple. They all come about the temple. It isn't lost, you know. It's just gone where it can hear better.”", {
        "Ask where it is": [
          flag("drowned-temple.known"),
          read("The old hand goes out, quite steady, and points east over the reeds. “Go in at the roof. The door's further down than you'd like.”"),
          note("The leech-gatherer says the drowned temple is a morning's wade east of the hut, and the way in is the roof."),
        ],
        "Ask for a cure": [read("It involves leeches. It works. You agree never to describe it to each other."), heal(16)],
        "Ask nothing": [read("“Now that,” says the leech-gatherer, “is rare.” You leave with a pot of very good soup inside you."), heal(8)],
      }),
    ],
  },
  {
    at: "1907",
    name: "Gibbet Cross",
    mark: "unknown",
    about: "The Giants' Stair meets an older road here. Four gibbets, one to each corner, and all of them full.",
    steps: [
      ask("“Friend,” says the one on the left. He's thin, but he's a good way off dead. “Friends. I sold a man a horse. It was a lord's man, and it was, I'll be honest, not much of a horse.”", {
        "Cut him down": [
          read(
            "He weighs nothing at all. “Varn keeps his ogres in the yard and his friends in the hall,” he tells you, when he's had some water, “and he sleeps in the high room with a lamp lit. He's afraid of the dark. I'd sell you that, but you've paid.”",
          ),
          xp(120),
          note("A horse-dealer cut down at Gibbet Cross says Sir Varn sleeps in the high room of the castle, with a lamp lit, and keeps ogres in the yard."),
        ],
        "Ask what was wrong with the horse": [read("“It was a cow,” he says.")],
        "Leave him": [read("“No, no,” he says, behind you. “I'd do the same.”")],
      }),
    ],
  },
  // Mount Cinder
  {
    at: "1916",
    name: "Mount Cinder",
    mark: "landmark",
    about: "The mountain itself: black below, red above, and a white scar of ice down its eastern side. It can be seen for days.",
    seen: 6,
    steps: [
      {
        do: "text",
        title: "Under the mountain",
        text: "The slope goes up into its own smoke. On the south side the rock has split, and the split breathes: in, for as long as you can hold a breath, and out again, hot. It's asleep. It isn't very asleep.",
      },
    ],
  },
  {
    at: "1814",
    name: "The Ash Gate",
    mark: "keep",
    about: "Two towers and an arch across the Ash Road, with no wall on either side of them.",
    steps: [
      ask(
        "A very old sentry in very old armour stands under the arch. “Halt,” he says. “Two hundred years I've held this gate. Nobody told me to stop.” He appears to be quite right about the two hundred years.",
        {
          "Relieve him of his post": [
            read("He thinks about it. Then he salutes, unbuckles his sword, and hands it to you hilt first. There's nobody holding it by the time you've got a grip. It's a good sword."),
            gift("sword_plus_1"),
            xp(200),
          ],
          "Report to him": [
            read("He listens to all of it, the stones, the king, the whole long road. “Carry on,” he says. For some reason that helps more than anything anybody has said to you in weeks."),
            heal(20),
          ],
          "Go round": [read("There's no wall. You could have gone round at any time. He looks so hurt that you nearly go back and do it properly.")],
        },
      ),
    ],
  },
  {
    at: "1515",
    name: "The Warm Stones",
    mark: "camp",
    about: "Flat black rocks beside the Cinder Track, as warm as a bed. Travellers sleep here, though never twice.",
    steps: [
      ask(
        "The heat goes right through a blanket. It's the best place to sleep for thirty miles. Scratched on the rock, by many hands: GOOD REST. BAD DREAMS. And under that: HE ASKS YOUR NAME. DON'T.",
        {
          "Rest a while": [heal(18), read("You dream of a very large person turning over in a very large bed. “Who's that?” he says, not unkindly. You wake up with your teeth shut tight.")],
          "Keep walking": [],
        },
      ),
    ],
  },
  {
    at: "2115",
    name: "The Ice Stair",
    mark: "landmark",
    about: "Steps cut in the edge of the glacier, each as high as your waist. The hot rock drips on them, and they never melt.",
    steps: [
      {
        do: "text",
        title: "The Ice Stair",
        text: "There are three hundred and sixty-five of them. Somebody has carved a small number on each. It's a calendar, and it stops, thirteen steps from the top, where a great many big boots have been going up and down with something heavy.",
      },
      note("The stair up the glacier above Lastlight is a calendar. The giants have been carrying the last days of the year up it."),
    ],
  },
  {
    at: "1616",
    name: "Fenwright's Last Camp",
    mark: "camp",
    about: "A ring of six stones around a hearth, on the mountain's western shoulder. The kettle is still there.",
    steps: [
      {
        do: "text",
        title: "Fenwright's Last Camp",
        text: "Six seats, and six cups turned upside down. They washed up before they went in. Under the kettle there's a scrap of oilcloth, and a letter that was never sent: “Dear Nan. It isn't the King that frightens me, it's how tired he is. If this goes as it should you'll have no trouble from him in your time. If it's needed again, tell them the stones want to go home. That's all they are. They're stones that want to go home. Yours, Aldous.”",
      },
      xp(200),
      note("Aldous Fenwright's last letter: the wardstones want to go home. That's all they are."),
    ],
  },
  // The islands
  {
    at: "0516",
    name: "The Careening Beach",
    mark: "camp",
    about: "A shelving beach where the pirates haul out their ships to scrape them. Barnacles lie about in heaps, like the leavings of a very dull feast.",
    steps: [
      ask("One hull is up on rollers with nobody near it, and a pot of tar is still warm.", {
        "Knock the rollers away": [read("She goes down the beach like a duchess down a staircase, out into the bay, and quietly under. That's one that won't be following you."), xp(150)],
        "Search the tents": [coins(60), read("Sixty crowns, a wooden leg, and a half-finished letter: “Dear Mother, I am doing very well in the shipping business.”")],
        "Leave it be": [],
      }),
    ],
  },
  {
    at: "0817",
    name: "No-Questions Landing",
    mark: "ford",
    about: "A stone jetty, swept clean, on the eastern island. A brass plate says: NO HAWKERS. NO HERALDS. NO QUESTIONS.",
    steps: [
      read("A path of raked white shell goes up from the jetty between two rows of cabbages. The cabbages have labels. They seem to have been given names: Euphemia, Lord Tarn, The Dean."),
      flag("bellamy.known"),
    ],
  },
  {
    at: "0918",
    name: "Bellamy's Folly",
    mark: "tower",
    about: "A tower no taller than a haystack, with eleven chimneys and a green door.",
    seen: 2,
    steps: [
      ask("Sir Bellamy answers the door himself, in an apron. He has a wooden spoon in one hand and a sword in the other, and he looks from one to the other as if deciding which of them you've come about.", {
        "Ask him nothing at all": [
          read("He waits. You wait. A pot boils over somewhere. “Oh, well done,” he says at last, and lets you in, and it's the best soup any of you have ever had. In the morning there's a purse on the step for the purser, and one for each of you."),
          heal(12),
          coins(300),
          xp(300),
          note("Sir Bellamy gave up being a hero to grow cabbages on an island. He's very happy, and would like it not to get about."),
        ],
        "Ask him why he came here": [read("“That,” says Sir Bellamy, “was a question.” The door closes. It isn't slammed. It's a good door.")],
      }),
    ],
  },
  {
    at: "1024",
    name: "The Bell Rock",
    mark: "stones",
    about: "One bare hill in the middle of the Long Deep. A bronze bell as big as a cottage hangs between two standing stones, and nobody has ever said who hung it.",
    seen: 3,
    steps: [
      ask("There's a rope. It's been spliced so often that none of it can be the first one. Round the stones, neatly stacked, are the offerings of everyone who came this far.", {
        "Ring it": [
          read("It's far too low to hear. You feel it in the soles of your feet, and then in the sea, going out in a ring. A long way off, on every side at once, something very large answers. Then the swell drops, and it's flat calm, and you'd swear you'd been let off."),
          xp(1000),
          note("The party rang the Bell Rock, in the Long Deep. Something answered."),
        ],
        "Help yourselves to the offerings": [coins(1500), read("Fifteen hundred crowns, near enough. The bell doesn't ring. It only looks at you, as far as a bell can."), foes("sea_serpent_lesser", 3, 180, "hostile")],
        "Leave an offering": [read("You add something of your own to the pile. It looks right there."), heal(20), xp(500)],
      }),
    ],
  },
  // The Gull Coast
  {
    at: "0412",
    name: "The Wreck of the Patient Anna",
    mark: "wreck",
    about: "A merchantman, upright on the sand a hundred yards from the sea, as if she'd been parked.",
    steps: [
      ask("The hatch is open. Something down there is moving about, sideways, a leg at a time.", {
        "Go down with a light": [foes("crab_giant", 3, 40, "attacks")],
        "Read the log in the cabin": [
          read("The last page says: “Sir Bellamy offers forty crowns for passage to the island and no questions. I have asked one, and have been thrown overboard. Am writing this from a barrel.”"),
          note("The Patient Anna's log tells of a man who paid forty crowns to be taken to an island in the Gulf, and no questions."),
        ],
        "Leave the crabs to it": [],
      }),
    ],
  },
  {
    at: "0813",
    name: "Gull Light",
    mark: "tower",
    about: "A white lighthouse on the one hill of the coast. By day it's a landmark for half the country round.",
    seen: 3,
    steps: [
      ask("The keeper is a woman of about ninety, and has the kettle on before you reach the door. “Three sorts come up here,” she says. “Lost, hiding, or after a view.”", {
        "After a view": [
          read(
            "From the gallery there's the whole Gulf, like hammered tin, and islands in it. “You won't get a boat,” she says. “Not till somebody puts out the wreckers' lights. After that you'll get a boat, and then you'll get pirates.” Inland, very small, there's a red spark. “That's Cinder. When I was a girl you couldn't see it by day.”",
          ),
          flag("heard.cinder"),
          flag("singing-cave.known"),
          note("From Gull Light: islands in the Gulf, no boats to them until the wreckers are put out, pirates on the western one, and a cave under the cliffs east of here that lights up on nights when there's no moon."),
        ],
        Lost: [read("“No you're not,” she says. “You're here.” It turns out to be good advice for most things.")],
        Hiding: [read("“Under the stairs,” she says. “There's a cushion.”"), heal(6)],
      }),
    ],
  },
  {
    at: "0613",
    name: "The Drying Racks",
    mark: "camp",
    about: "A mile of split herring on poles, along the Shore Road. You smell it before you see it, and for a day after.",
    steps: [
      read(
        "A girl with a stick is in charge of the gulls, of which there are about four thousand. “One each,” she says, looking at your packs. “Don't let them see you've got it.” You eat with your backs together, facing outward.",
      ),
      gift("rations_iron", 2),
    ],
  },
  {
    at: "1015",
    name: "Ferrow Mouth",
    mark: "ford",
    about: "The Ferrow ends here in a mile of sandbars. The Shore Road picks its way over them at low tide.",
    steps: [
      ask("A line of lanterns lies half buried in the sand, all with green glass. Whoever lost them was walking toward the cliffs to the west, and not wanting to be seen from the village.", {
        "Follow the line": [
          flag("singing-cave.known"),
          read("It stops at the cliff's foot. When the wave draws back there's a gap, and a gust of warm air, and somebody very bad at it playing a concertina."),
          note("Smugglers' lanterns at Ferrow Mouth lead to a cave under the cliffs, just west along the shore."),
        ],
        "Take a lantern": [gift("lantern"), read("Green glass and all. It makes everybody look seasick.")],
        "Go on": [],
      }),
    ],
  },
  {
    at: "1215",
    name: "The Salt Pans",
    mark: "mine",
    about: "Shallow square pools, white at the edges. The salters say the mountain does half their work for them.",
    steps: [
      {
        do: "text",
        title: "The Salt Pans",
        text: "The salters work barefoot, and that isn't bravery. “Feel it,” says one. The ground is warm. “It was never warm in my mother's day. We used to have to wait for the sun.” She rakes for a while. “I'd rather wait for the sun.” Up the coast road there's work and beds. Up the track there's Cinder, and she turns her back on it when she says so.",
      },
      flag("heard.cinder"),
    ],
  },
];
