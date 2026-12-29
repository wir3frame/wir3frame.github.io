// What people say on "The Road to Mount Cinder" (WILDERNESS-PLAN W7): the taverns' rumours, the jobs that
// lead to the new sites, how the wardstones go home from any town, and where each town's own quest points next.
import type { Rumour } from "../../../module/sidecar";
import type { SitePlan } from "../../../editor/site-generator";
import type { DoorId, ZoneId } from "./map";

type Told = Pick<Rumour, "text" | "zone" | "untrue" | "when" | "flag"> & { zone?: ZoneId };
const until = (flag: string) => [{ flag, set: true as const, not: true }];
const after = (flag: string) => [{ flag, set: true as const }];
/** Talk of a site puts it on the party's map. */
const shows = (site: DoorId) => ({ key: `${site}.known`, value: true as const });

/**
 * The tables of each town. A rumour that names a zone gets its danger from the zone's levels and the town's
 * (see the source), so none of them can be wrong about that. `untrue` ones are wrong about something else.
 */
export const RUMOURS: Record<string, Told[]> = {
  brackenford: [
    { zone: "thornwood", text: "“Father used to say the Thornwood lets you in for nothing and charges on the way out. He'd three fingers on that hand.”" },
    { zone: "thornwood", text: "“The Mill Road's safe enough while the sun's on it. The carters go through at a trot, and they don't stop to look at the boots.”" },
    { zone: "downs", text: "“You'll see lights on the downs some nights, going along in a row, like people coming home from church. There's no church up there.”" },
    { zone: "cinder", text: "“That smudge in the south? That's Mount Cinder. Don't point. My gran said he feels it.”" },
    { zone: "marches", text: "“A tinker came in by the east road last week. Walked straight through the town and out the other side, and never stopped to sell a pan.”" },
    { text: "“Ferrow's Crossing is paying for swords. A hundred crowns, I heard, and all the wagons you can drink.”", when: until("helm.taken") },
    { text: "“Every town on the old roads has a waystone. They're only good for sitting on, my dad said. Mind you, my dad sat on ours and dreamed about Brackenford for a week.”" },
  ],
  "ferrows-crossing": [
    {
      zone: "hearthlands",
      text: "“There's goblins in the low hills by the river. You can hear them at night, laughing. It's not a nice laugh. It isn't about anything.”",
      when: until("cackling-holes.done"),
      flag: shows("cackling-holes"),
    },
    { zone: "coast", text: "“Kingsroad south takes you to the sea by dark. If a man with a green lantern offers you a short cut, you're not in that much of a hurry.”" },
    { zone: "marches", text: "“Marcher Road? I drove it for twenty years. I stopped the day I saw my own cousin's helmet up on a stick.”" },
    { zone: "cinder", text: "“The ash was grey when I was a lad. Now it's black, and it's warm. I'm only a drover. I just say what lands on the wagon.”" },
    { text: "“They say Gharak's helm is solid gold under the paint, and that's why the Reeve wants it.”", untrue: true, when: until("helm.taken") },
  ],
  siltwick: [
    {
      zone: "thornwood",
      text: "“Something's living in the old watchtower on the Woodward's Path. It isn't a watch. They light the lamp when there's a boat worth robbing.”",
      when: until("blind-tower.done"),
      flag: shows("blind-tower"),
    },
    { zone: "thornwood", text: "“Never whistle in the Thornwood. It isn't bad luck. It's just that something always finishes the tune.”" },
    { zone: "downs", text: "“Pippin End sends us cider and we send them eels, and neither of us asks what the other one does with them. Mind the green mounds on the way up. Don't sit on them.”" },
    { zone: "coast", text: "“Tide's wrong. It's been wrong since midwinter. The boats go out by the Gulf and come back by the river, and the men won't say what turned them round.”" },
    { zone: "rimefang", text: "“Six went up the Rimefang last spring. All veterans. One came down, and he sells ice now, and he cries when he cuts it.”" },
    { text: "“There's a mermaid under the bridge who grants wishes. She gave my brother a wish. He wished for a fish.”", untrue: true },
  ],
  "pippin-end": [
    {
      zone: "downs",
      text: "“There's a fort on Kingsdown, all bank and ditch, older than the kings. It was empty till the orcs found out how good the view is.”",
      when: until("kingsdown.done"),
      flag: shows("kingsdown"),
    },
    { zone: "downs", text: "“If you meet a shepherd at dusk and he doesn't throw a shadow, be polite. He was a good shepherd.”" },
    { zone: "rimefang", text: "“The guides at Vesper Cross ask how old you are, and if you've made a will. That isn't a joke they've got. It's a form.”" },
    { zone: "rimefang", text: "“White as milk, she is, and as big as the tithe barn. When she goes over, the bees don't fly for a day.”", when: until("ward4.set") },
    { zone: "thornwood", text: "“The Woodward's Path is quicker than going round by Brackenford. So's falling down a well.”" },
    { text: "“An ant can carry forty times its own weight. We've been working out what a judge weighs.”", when: until("honeycomb.charter.done") },
    { text: "“King Aldermere's buried standing up, so he can be first out. I helped dig. All right, my great-great-grandad did.”", untrue: true },
  ],
  "vesper-cross": [
    {
      zone: "rimefang",
      text: "“The giants up at Cartbreaker have started building with our wagons. There's a tower now. My aunt's caravan is the front door.”",
      when: until("cartbreaker.done"),
      flag: shows("cartbreaker"),
    },
    { zone: "rimefang", text: "“If the snow's blue, walk on it. If it's white, poke it. If it's pink, go home.”" },
    {
      zone: "marches",
      text: "“Twenty lances rode down the Giants' Stair to have a word with the new lord of Varnholt. We got the horses back. He's very correct about horses.”",
      when: until("ward5.set"),
    },
    { zone: "marches", text: "“Drymere's a day and a half down the Stair, if you go when I tell you, stop when I tell you, and don't look at the cross.”" },
    { zone: "cinder", text: "“On a clear night there's a red light in the south that isn't a star. The guides use it. They call it the Pilot, and they never, ever steer towards it.”" },
    { text: "“You want to kill a white dragon, you just need a mirror. She's never seen how old she's got.”", untrue: true, when: until("ward4.set") },
  ],
  drymere: [
    {
      zone: "marches",
      text: "“There's a temple in the fen that went down in a single night, bells and all. The lizard folk pray in it now. It's dry inside, they say. That's what worries me.”",
      when: until("drowned-temple.done"),
      flag: shows("drowned-temple"),
    },
    { zone: "marches", text: "“Varn's men buy lamp oil. Barrels of it. For a castle with nobody living in half of it. What does a man like that want with so much light?”", when: until("ward5.set") },
    { zone: "cinder", text: "“The Ash Road's open. It's always open. It's not as if anybody comes back along it to shut it.”" },
    { zone: "cinder", text: "“Forty priests of the Ashen Hand went south through this gate in one week, singing. I counted them. I haven't stopped hearing the tune.”", when: until("ward6.set") },
    { zone: "rimefang", text: "“The Giants' Stair wasn't built by giants. It was built for them. There's a difference, and somebody was paid for it.”" },
    {
      text: "“Everyone who ever served the Ashen Hand answered to somebody at Varnholt. The rat-king, the witch, that woman in the barrow. It's all in one hand, on one sort of paper.”",
      when: after("ward4.set"),
    },
    { text: "“They're going to dig a canal to the sea. It'll be done by spring.”", untrue: true },
  ],
  lastlight: [
    { zone: "cinder", text: "“He turns over at three in the morning. You feel it in the cups. If he ever does it twice in a night, don't pack.”", when: until("ward6.set") },
    {
      zone: "cinder",
      text: "“The worms come up where it's soft. You'll see the ground go like a cloth with a cat under it. Walk away, sideways. They're slow. They've never had to be anything else.”",
    },
    { zone: "cinder", text: "“Morwen came through here thirty years ago, a slip of a girl with a lamp, asking the way. We told her. I think about that.”", when: until("ward6.set") },
    { zone: "marches", text: "“We get our flour from Drymere, when it comes. Three wagons in five. We don't ask after the other two, we just bake smaller.”" },
    { zone: "coast", text: "“There's a track goes west down to Cinderwharf. Two days, and nothing on it worse than the weather, if you leave out the first day.”" },
    { text: "“If you hold your breath from here to the summit you can walk past the King and he'll take you for one of his own.”", untrue: true },
  ],
  gullhaven: [
    {
      zone: "coast",
      text: "“There's singing under the cliffs, nights with no moon. Four parts, and the bass is flat. Spirits don't sing flat. Spirits don't unload barrels, either.”",
      when: until("singing-cave.done"),
      flag: shows("singing-cave"),
    },
    { zone: "coast", text: "“If a crab waves at you, wave back. If it's bigger than you are, wave from further off.”" },
    { zone: "thornwood", text: "“We don't buy timber from the Thornwood any more. The last ship we built with it kept trying to go home.”" },
    { zone: "cinder", text: "“Cinder's lit the clouds from underneath since the autumn. Handy for the fleet. Nobody's said so out loud.”" },
    { text: "“Nothing sails till those lights under the cliffs are out, and that's flat. Four ships since midsummer, and every one of them steering by a lamp that wasn't there.”", when: until("singing-cave.done") },
    {
      zone: "gulf",
      text: "“The pirates are out of an island in the west of the Gulf. You'll know it by the smoke. They're not hiding. Who'd they be hiding from?”",
      when: until("pirates-hold.done"),
      flag: shows("pirates-hold"),
    },
    { zone: "deep", text: "“A turtle came up under the Margery Daw, out past the islands. We thought it was a reef. We'd got a man ashore on it with a rope before it opened its eyes.”" },
    { zone: "isles", text: "“Old Bellamy went out to the eastern island with a hundred crowns' worth of books and a cook. The cook came back. She says he's happy, and she won't say anything else.”" },
    { zone: "deep", text: "“Past the islands the line runs out and never finds a bottom. We call that the Long Deep. We don't call it often.”" },
    { text: "“The harbour bell rings by itself the night before a wreck. Rang last night. Rang the night before. We've had the bell looked at.”", untrue: true },
  ],
  cinderwharf: [
    {
      zone: "cinder",
      text: "“People come off the boats and ask for the road to Mount Cinder. I send them up the coast to Gullhaven. They've all come back and thanked me but one, and he was a tax inspector.”",
    },
    { zone: "cinder", text: "“The track up to Lastlight has warm stones to sleep on. If you wake and find you've been telling somebody your name, get up and go. Leave the blankets.”" },
    { zone: "coast", text: "“Green lanterns on the sand means a boat's in, and we've all gone deaf till morning.”", when: until("singing-cave.done"), flag: shows("singing-cave") },
    { zone: "hearthlands", text: "“Up the Kingsroad it's all turnips and tollbooths, bar the hobgoblins. You want to start there, if you're starting.”" },
    { zone: "gulf", text: "“Gullhaven's a day by water, with a wind, or three by land. If you go by water, count the sails. There should be one, and it should be yours.”" },
    { zone: "deep", text: "“There's a rock, five days out if you hold south, with a bell on it. Nobody hung it. My uncle heard it. He keeps bees now, in the hills.”" },
    { text: "“The Wharfinger's never once been wrong about a cargo. He's got a box in there now that he won't put his name to.”" },
  ],
};

/**
 * What a captain or guard says of each land to anyone who asks. They say who should go, not how it looks from
 * their own gate, so it holds for a party of any level.
 */
export const PLAINLY: Record<ZoneId, [string, string]> = {
  hearthlands: [
    "The Hearthlands? Goblins, and the odd wolf. New boots can walk it, if they walk it together.",
    "The Hearthlands is where you start. If you can't manage that, there's always turnips.",
  ],
  thornwood: ["The Thornwood wants people who've been in a fight or two. Keep to the road, and be off it by dark.", "The Thornwood: not on your first day out, and not at night on any day."],
  downs: [
    "On the Barrow Downs the dead get up. I wouldn't send anyone there who hasn't come through a few bad nights already.",
    "The Barrow Downs has orcs on top and worse underneath. Go when you've some scars to show for yourselves.",
  ],
  rimefang: [
    "The Rimefang is giants, and one thing that eats giants. Veterans go up. Some of the veterans come down.",
    "Beginners die on the Rimefang. I don't say so to be cruel. I'm the one who writes to their mothers.",
  ],
  marches: [
    "The Varnholt Marches? Ogres on the road, and trolls off it. I know six people I'd let go, and four of them have.",
    "The Varnholt Marches will kill you if you've never beaten a giant. If you have, it'll try harder.",
  ],
  cinder: [
    "Mount Cinder is for heroes, and I don't mean that kindly. Everything on it is hungry or on fire.",
    "Nobody should be on Mount Cinder who isn't the best there is. If you're wondering whether you are, you aren't.",
  ],
  coast: [
    "The Gull Coast is smugglers and pirates. If you've been in a fight or two you'll do well enough.",
    "The Gull Coast's kind to people who can swim and count. Mind the pirates. They hunt in dozens.",
  ],
  isles: [
    "The Gull Isles? You'd need a ship, and a few hard fights behind you. There's things on those beaches that used to be crews.",
    "The Gull Isles want a crew that's come through worse than wolves. The pirates live there because nobody else will.",
  ],
  gulf: [
    "The Gulf's no place to learn. Go when you've some scars, take a navigator, and stay in sight of land.",
    "The Gulf has pirates on top and sharks underneath. Seasoned people cross it. The rest go round by the road.",
  ],
  deep: [
    "The Long Deep is for people who've beaten giants and got bored. There's nothing out there but weather with teeth.",
    "Nobody sails the Long Deep who has anything to come home to. If you've slain a dragon, you might see how you go.",
  ],
};

/** A job that leads to one of the new sites, and pays when its last room is won. */
export interface Quest {
  site: DoorId;
  name: string;
  plan: Omit<SitePlan, "levels">;
  about: string;
  town: string;
  giver: { id: string; name: string; preset: string; room: string; label: string };
  title: string;
  offer: string;
  hint: string;
  thanks: string;
  gp: number;
  xp: number;
}
export const QUESTS: Quest[] = [
  {
    site: "cackling-holes",
    name: "The Cackling Holes",
    plan: { kind: "lair", size: "small", seed: 11, holders: "goblins" },
    about: "A bank of red clay above the Ferrow, with holes in it, and laughter coming out of the holes. There are goat bells hung round the largest one, all different.",
    town: "ferrows-crossing",
    giver: { id: "sorrel", name: "Old Sorrel", preset: "farmer", room: "moss", label: "Talk to the goatherd who has no goats" },
    title: "Sorrel's Goats",
    offer:
      "“I'd thirty goats at midsummer, and every one had a bell, and every bell its own note. I could tell you who was where in the dark. Now I hear them at night from over the river, all at once, and there's laughing. I don't want the goats. I know about the goats. I want it to stop.”",
    hint: "“A bank of red clay, south of here, this side of the road. Go when it's light. They laugh less.”",
    thanks: "“I sat out last night and there was nothing. Just the river. I'd forgotten it had a tune.”",
    gp: 100,
    xp: 100,
  },
  {
    site: "blind-tower",
    name: "The Blind Watchtower",
    plan: { kind: "tower", size: "small", seed: 5, holders: "bandits", back: true },
    about: "A round tower over the Woodward's Path, with its windows bricked up on the side toward the river. The lamp at the top is new, and very clean.",
    town: "siltwick",
    giver: { id: "ilvane", name: "Ilvane", preset: "elf_scout", room: "maren", label: "Meet the elf who is watching the river" },
    title: "The Lamp That Lies",
    offer:
      "“That light on the hill says deep water. It is lying. Three boats have believed it since the new moon, and the people at the bottom of it don't leave anyone to complain. I can shoot out a lamp. I can't shoot out a man's hand lighting it again.”",
    hint: "“North, on the Woodward's Path. The windows on the river side are bricked, so they cannot see who comes that way. And they had help building, so there's a drain.”",
    thanks: "“There was a boat last night, and it went by. That's all. It simply went by. Thank you.”",
    gp: 250,
    xp: 200,
  },
  {
    site: "kingsdown",
    name: "The Fort on Kingsdown",
    plan: { kind: "fort", size: "small", seed: 5, holders: "orcs", back: true },
    about: "Three rings of bank and ditch round the top of Kingsdown, older than any of the kings. There's a new fence along the inmost one, made of other people's gates.",
    town: "pippin-end",
    giver: { id: "corrie", name: "Corrie Fell", preset: "huntsman", room: "brannoc", label: "Hear out the shepherd with the bandaged head" },
    title: "Every Gate on the Downs",
    offer:
      "“They took the gates. Not the sheep, first: the gates. Every gate on the north side, and then of course they'd no need to take the sheep, the sheep just went. There's forty gates in that fence. I hung most of them. One's got my little girl's height marked up the post.”",
    hint: "“Northwest, the flat-topped hill. They keep a good watch on the road side. They're orcs, though. They get bored on the other three.”",
    thanks: "“I've hung the lot again. Thirty-nine and a half. She's grown, too. I had to add a bit.”",
    gp: 500,
    xp: 400,
  },
  {
    site: "cartbreaker",
    name: "Cartbreaker Steading",
    plan: { kind: "fort", size: "middling", seed: 5, holders: "gnolls", back: false },
    about: "A stockade the height of a church, built out of wagons. Some of them still have the names of the owners on the side, and one has curtains.",
    town: "vesper-cross",
    giver: { id: "rusk", name: "Captain Rusk", preset: "captain", room: "halvard", label: "Ask Captain Rusk about the bounty on giants" },
    title: "The Bounty on Giants",
    offer:
      "“You've fought before, I can see it by how you sit. Good. I don't send the other kind. There's a steading up above the Stair with hill giants in it. Every ogre and gnoll that likes an easy life has moved in with them, and they're building a town out of our trade. The guild is paying a thousand. I'd pay it myself if I had it.”",
    hint: "“Northeast, a day and a bit, at the head of the valley above the Giants' Chair. Take the small ones first. The big ones are slow to get up.”",
    thanks: "“Eleven wagons came through on Thursday, and I stood in the road like a fool and counted them twice.”",
    gp: 1000,
    xp: 800,
  },
  {
    site: "drowned-temple",
    name: "The Drowned Temple",
    plan: { kind: "temple", size: "middling", seed: 5, holders: "marsh", back: false },
    about: "The roof of a great temple stands a man's height out of the reeds, with a stair cut down through it. Below, against all reason, it's dry. Below, somebody is singing.",
    town: "drymere",
    giver: { id: "sunniva", name: "Archivist Sunniva", preset: "sage", room: "post", label: "Answer the notice at the city archive" },
    title: "What the Temple Heard",
    offer:
      "“It went down in one night, two hundred years ago, the same night Fenwright bound the King. The priests had sung for him, you see. The King, I mean, not Fenwright. When he stopped answering they sank the place, so as to be nearer. The lizard folk have found the hymn book. I would very much like them to stop before anyone answers.”",
    hint: "“South and a little east, in the deep fen, three days if you go round and two if you're fools. The leech-gatherer knows it. Go in by the roof.”",
    thanks: "“I've put the hymn book on the high shelf. I had to stand on the other hymn books. Nobody will ever look there. It's filed under gardening.”",
    gp: 2000,
    xp: 1600,
  },
  {
    site: "singing-cave",
    name: "The Singing Cave",
    plan: { kind: "cave", size: "small", seed: 5, holders: "bandits", back: false },
    about: "A gap under the cliffs that you'd miss at any state of the tide but one. Inside there's a green lantern on a hook, and a sign in good clear lettering: WIPE YOUR BOOTS.",
    town: "gullhaven",
    giver: { id: "vane", name: "Harbourmistress Vane", preset: "lady", room: "quill", label: "See Harbourmistress Vane about the smugglers" },
    title: "The Bass Is Flat",
    offer:
      "“I can put up with smuggling. My mother was a smuggler. But this lot have been wrecking to fill their orders, and my mother would've had the skin off them. Find the cave. Put them out of it. If any of them can sing, send him to me: the harbour choir is a disgrace.”",
    hint: "“East along the Shore Road, under the cliffs, near the mouth of the Ferrow. Follow the green lanterns. They follow them, so they must work.”",
    thanks: "“Quiet as a church, thanks to you. Quieter than ours. You didn't happen to keep the tenor?”",
    gp: 250,
    xp: 200,
  },
  {
    site: "pirates-hold",
    name: "The Pirates' Hold",
    plan: { kind: "fort", size: "small", seed: 5, holders: "pirates", back: false },
    about: "A stockade of ships' ribs on a hill over a black beach, with a figurehead at every corner. The figureheads have all been turned to look out to sea, except one, which has been turned to the wall.",
    town: "gullhaven",
    giver: { id: "harrow", name: "Captain Bess Harrow", preset: "captain", room: "peggy", label: "Buy a drink for the captain with no ship" },
    title: "The Ribs of the Constance",
    offer:
      "“I'd a ship. The Constance, sixty foot, and sweet as a nut. They took her off the western island in the spring, and they didn't want her for sailing. They wanted the timber. They've built a fort out of her. I can see it from the Light, on a clear day, and that's my own keel they've got for a gatepost. Hire yourselves a hull and go and put them out of my ship.”",
    hint: "“The western island, two hours off the coast. When the wreckers' lights are out, the harbour office will find you a hull. Take a navigator, or don't lose sight of land. And if you see two sails, one of them's not friendly.”",
    thanks: "“I went out and had a look. They'd kept the figurehead. Turned her to the wall, so she shouldn't see. Well, she's seen now. I'll be building again by spring.”",
    gp: 600,
    xp: 500,
  },
];

/** How each wardstone goes home, from whichever town the party brings it to, and the way to the next. */
export const WARDS: { title: string; text: string; says: string }[] = [
  {
    title: "The first stone",
    text: "The waystone on the green is grey and plain, and there's a hollow in the side of it that you'd have sworn wasn't there this morning. The wardstone goes into it like a key. There's a sound like a bell, a long way down, and it's gone: home, to its own socket in the ring at Brackenford. A thread of blue light runs out over the roofs, to the dark line of the Thornwood.",
    says: "“It's here! I'm looking at it!” The voice is Warden Elspeth's, and it's coming out of the waystone. “It's showing us the next one. The Thornwood, west of Brackenford: and Malk's letter said a witch named Nettle has it. The council's hundred crowns will be with whoever keeps the inn there. Rest first. Then go.”",
  },
  {
    title: "The second stone",
    text: "The second stone goes into the waystone with a click, and somewhere far off a river that has run grey for a month runs clear. The light points to the downs, and the long mound of the Barrow of Aldermere. Some children who have never seen you before are already playing at being you.",
    says: "“To the barrow of the old kings,” says Elspeth's voice, out of the stone. “It's north of Brackenford, on the downs, past Pippin End. Nettle's charm named a Sister Vey. If you pass this way first, Halvard and Nell have something for you: silver, and holy water. The dead won't stay dead around that one.”",
  },
  {
    title: "The third stone",
    text: "The third stone sinks into the waystone, and all over the town the dogs stop howling, for the first time in a month. The light runs up, far up, to the snow on the Rimefang.",
    says: "“The Rimefang,” says Elspeth's voice, and for a moment nothing else. “Vey's journal says a dragon lies on the fourth. A dragon. Go to Vesper Cross, under the pass. There are guides there. Listen to them. Please.”",
  },
  {
    title: "The fourth stone",
    text: "The fourth stone burns white in the waystone, and up and down the street people come out of their doors with their hands held out, because the hearths are warm again. The light points to the Marches, to a crag with a castle on it.",
    says: "“Varnholt.” Elspeth sounds as if she's sitting down. “Sir Varn, the man who holds it, sat at my table at midwinter. It was all him: the rat-king, the witch, that woman in the barrow. They all answered to someone there. He was planning to burn us even while he passed the salt. Be careful in that place.”",
  },
  {
    title: "The fifth stone",
    text: "The fifth stone goes in, and the waystone blazes so bright that it's noon in the street at any hour. The light runs straight and hard to the smoking peak of Mount Cinder. The whole town comes out with candles and stands about, and nobody says much.",
    says: "“One more,” says Elspeth's voice. “Morwen has it, under the mountain, right over the King. The Ash Road goes there from Drymere, and the last roofs on it are Lastlight's. She was going to lay six stones on that altar. She's got one, because of you. Go and take it.”",
  },
  {
    title: "The sixth stone",
    text: "You lay the last stone in the hollow. For a moment nothing happens. Then it's gone, and every waystone on every green in the country lights up blue at once, and far away Mount Cinder gives one long sigh, and its smoke thins, and stops. The Ashen King sleeps. Somebody starts ringing a bell, and then everybody does.",
    says: "“It's done.” She's crying, or laughing. “Two hundred years, and it's done again, and this time it was you. Come home when you're ready. Come and see them all lit. There's no hurry now. There's no hurry about anything.”",
  },
];

/** What each town's own quest says as it closes: where to go next, and why. */
export const ONWARD: { prefix: string; npc: string; zones: ZoneId[]; text: string; journal: string }[] = [
  {
    prefix: "lowwater",
    npc: "quill",
    zones: ["downs"],
    text: "“One thing more. The Eels had a buyer for the timber: orchard props, forty foot long, for a hole that wasn't there yet. The order's from Pippin End, on the downs, and it's dated the week before the ground fell in. I'd go and ask who knew. Take the road by Brackenford, unless you like trees.”",
    journal: "The Red Eels were selling pit props to someone at Pippin End, before the orchard sank. Harbourmaster Quill thinks somebody should ask about it.",
  },
  {
    prefix: "honeycomb",
    npc: "pome",
    zones: ["rimefang"],
    text: "“There were theatre tickets in the ants' heap. Forty of them, for a playhouse in Vesper Cross, and every one dated tomorrow. I've a nephew in Vesper Cross. He's fond of the theatre. It's up the Pass Road: you'd be doing an old woman a kindness.”",
    journal: "Dame Pome found forty theatre tickets for Vesper Cross in the ants' heap, all dated tomorrow. She has a nephew there.",
  },
  {
    prefix: "encore",
    npc: "lucan",
    zones: ["marches"],
    text: "“Do you know what paid for sixty years of candles? I looked in the box office. Silver, new silver, with a cloud on it, and it's damp. It never dries. They mint it over Drymere, at the bottom of the Stair, and Drymere hasn't seen rain in a year. I should call that a plot, if I were writing it.”",
    journal: "The playhouse was paid for in damp silver stamped with a cloud, minted over Drymere, where it no longer rains.",
  },
  {
    prefix: "stormrent",
    npc: "ada",
    zones: ["cinder"],
    text: "“He'd a customer, that giant. We've found the ledger. A whole winter, bought and paid for, delivered to a glacier above Lastlight. Who buys a winter? Lastlight's on the shoulder of Mount Cinder, and I wouldn't send a dog up there. I'd send you, though. I mean it kindly.”",
    journal: "The cloud giant sold a whole winter to somebody on the glacier above Lastlight, on the shoulder of Mount Cinder.",
  },
  {
    prefix: "longyear",
    npc: "strike",
    zones: [],
    text: "“It's tomorrow! It's really tomorrow. Now there's only the King under the mountain to see to, and if he sleeps, why, there'll be a day after that as well.”",
    journal: "The year has turned at Lastlight. There's only the King under the mountain left to see to.",
  },
];
/** The Reeve's word when Gharak's helm is on her door. */
export const HELM_NEXT =
  "“There's a thing I don't like, though. That warlord had a map, and a purse of river-silver, and orders. Hobgoblins don't write orders. The silver's from Siltwick, west through the Thornwood. You're good at this. Go and be good at it there.”";

export const START_TEXT =
  "Brackenford, where the Bracken bends under the hills, and four roads meet. For two hundred years six wardstones have shone in the standing stones on the green, and the town hardly thought about them. Three nights ago, on the dark of the moon, all six were prised from their sockets and carried off. Since then ash has fallen with the rain, the hearths won't burn hot, and the old folk look south, to where Mount Cinder has begun to smoke. Warden Elspeth keeps the Wardring. She's looking for anyone brave enough to bring the stones home. The whole country is outside the gate, and not all of it wants you yet: ask, before you walk.";
