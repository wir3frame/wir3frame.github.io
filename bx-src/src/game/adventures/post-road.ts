// The Last Post of Winter. The roads are public, but the four sealed mailbags
// must be read in order. Each postmaster keeps a copy of the next address.
import { blankAdventure, blankDungeon, payloadOf } from "../../editor/model";
import { buildSettlement } from "../../editor/settlement-generator";
import { buildSite } from "../../editor/site-generator";
import type { Foe } from "../../editor/world-balance";
import { addTown, allHexes, chart, layRoute, lineTo, namePlace, setMark, startMap, tellOf } from "../../editor/world-model";
import type { QuestSpec, ZoneSpec } from "../../engine/bxapi";
import { emptySidecar } from "../../module/bxmod";
import { siteDone } from "../../module/site";
import type { Sidecar, Step } from "../../module/sidecar";
import { LEGEND } from "./cinder/map";
import { ask, coins, flag, has, lacks, note, say } from "./cinder/places";
import { wandering } from "./dungeon-kit";

const NAME = "The Last Post of Winter";
const rows = [
  "mmhhhhhmmmmm",
  "hhbhhhhmmbbm",
  "hbbhgsshhsbh",
  "fffggghhbbbh",
  "ffffggghhbbh",
  "fffgccgghhhh",
  "fggggcgggwhh",
  "gssgcsggwwwh",
  "ggggggwwwwww",
  "ggffgwwwwwgg",
];
export const posts = [
  {
    town: "Rushwick",
    home: "0208",
    land: "The Hazel Lanes",
    who: "Nell Two-Pence",
    preset: "post_nell",
    room: "post",
    id: "rook",
    site: "Rook Tollhouse",
    at: "0205",
    kind: "tower",
    holders: "bandits",
    about: "The toll rope is strung with hundreds of little brass bells. Each has a letter rolled up inside.",
    request:
      "A post horse came back through the north gate with a funeral wreath round its neck. Someone up at the tollhouse has been opening the mail. Bring me the blue bag.",
    find: "Inside the blue bag is a tax roll dated tomorrow. Someone has crossed out every name in Rushwick, including yours.",
    answer: "Look at the ink. Eelblack. Only the reed cutters of Sedge sell the stuff, and they keep a receipt for every pot.",
  },
  {
    town: "Sedge",
    home: "0608",
    land: "The Ink Fens",
    who: "Ivo the Inkman",
    preset: "post_ivo",
    room: "pome",
    id: "vat",
    site: "The Drowned Press",
    at: "0909",
    kind: "temple",
    holders: "marsh",
    about: "A press the size of a cottage thumps beneath the marsh. Wet sheets come up through the reeds like lily pads.",
    request: "I sold them one pot. They sent it back full of teeth. The old temple past the reed beds has a press. Find the printer’s red satchel.",
    find: "The printer has set an obituary for every living soul in the valley. In the red satchel is a proof bearing the seal of a dead judge.",
    answer: "Judge Vale! They buried him at Cairnwatch with his seal. My mother stood on my feet so I could see the coffin go by.",
  },
  {
    town: "Cairnwatch",
    home: "0603",
    land: "The Chalk Graves",
    who: "Sister Linn",
    preset: "post_linn",
    room: "maren",
    id: "writ",
    site: "Barrow of Appeals",
    at: "0302",
    kind: "barrow",
    holders: "undead",
    about: "Petitioners carved their pleas in the soft chalk of the tomb. The newest hand has written just one word, AGAIN.",
    request:
      "The judge heard one last case after he died. We could hear his gavel knocking through the turf. Fetch his black dispatch box from the western barrow.",
    find: "The box holds a verdict and a map. Under a law against abandoned villages, the Crown may take every house in a town with no living inhabitants.",
    answer: "Our new regent means to kill us all on paper. Take the verdict to the last honest officer in Highwax. She commands the post.",
  },
  {
    town: "Highwax",
    home: "1003",
    land: "The Cinder Crags",
    who: "Marshal Orra",
    preset: "post_orra",
    room: "halvard",
    id: "wax",
    site: "The Vermilion Keep",
    at: "1106",
    kind: "keep",
    holders: "gnolls",
    about: "Hot wax seeps through the murder holes. Inside, the regent’s hired pack stamps the death warrants with iron paws.",
    request: "The regent has fled. His pack still holds the great seal in the keep to the south. Get it here before the post goes out at dawn.",
    find: "A paw the width of a shield falls from its chain. Beneath it lies the great seal, still hot, and the first bundle of letters addressed to the dead.",
    answer: "Witnessed by six couriers and sealed in open court. Every household shall receive a letter certifying that the people in it are alive.",
  },
] as const;
// Keep these keyed to the site seeds. The field's furniture is also used in
// both exploration views, so the room text describes what is on the floor.
const chambers = {
  rook: {
    name: "The sorting loft",
    description:
      "The toll lord has laid four routes out in brass pins on the sorting tables. A brazier burns beside a crate of opened mail. On the sill, a rook hops sideways with a gold ring in its beak.",
    rows: ["############", "#X..B...O..#", "#.T......T.#", "#....M...;.#", "#..;....;..#", "#.X......T.#", "#....@.....#", "############"],
    traces: {
      "Entry hall": "A slate prices each crossing. A man costs a penny, a horse costs three, a sealed letter costs a tooth.",
      "Linen room": "Somebody has been unpicking blue thread from the seams of empty mailbags.",
      Menagerie: "The cages hold rooks trained to follow riders. A wet scrap tied to one leg reads SEDGE.",
    },
  },
  vat: {
    name: "The printer’s altar",
    description:
      "The press hangs from two great pillars over an altar black with ink. A chain runs from the treadle down a crocodile’s throat. Each time it rolls, the platen falls.",
    rows: ["############", "#...P.A.P..#", "#.O......O.#", "#...~M.....#", "#..~.....,.#", "#.B......X.#", "#....@.....#", "############"],
    traces: {
      "The porch": "The threshold is laid with spent type. Every other letter is a D.",
      "Chapel of names": "A line of wet sheets lists the residents of Rushwick by height, down to the last newborn.",
      "The nave": "One procession of webbed prints goes towards the sanctum. Another comes back dragging bundles.",
      "Embalmers' room": "A recipe for waterproof ink calls for oak galls, rainwater and a single drop of embalming oil.",
    },
  },
  writ: {
    name: "The last hearing",
    description:
      "Two stone witnesses face the bench. Shackles lie open among the bones of the jury. Judge Vale raises a mallet in a hand wound tight with linen.",
    rows: ["############", "#%..*A...%.#", "#.S......S.#", "#..%.M..%..#", "#..~....~..#", "#.%......%.#", "#....@.....#", "############"],
    traces: {
      Antechamber: "A brass notice asks all appellants to remove hats, swords and beating hearts.",
      "Horse grave": "The animal still wears the livery of the winter post. A little wax rook hangs from its bridle.",
      "Hidden room": "Under the dust lie rejected copies of the verdict. Each has the word FORGERY cut through all its pages.",
    },
  },
  wax: {
    name: "The warrant forge",
    description:
      "A giant tends the wax hearth. The gnolls slide warrants across the long table to the stamping anvil. A loop of chain over the giant’s wrist works the great iron paw.",
    rows: ["##########", "#.HB...X.#", "#.N....T.#", "#..~M....#", "#..~...,.#", "#.O....T.#", "#...@....#", "##########"],
    traces: {
      "The gate": "Red handprints mark the height of every courier taken this winter.",
      Stables: "The stalls are empty. The horses have gone out saddled for a long journey, with no feed for the way back.",
      Kitchen: "A cook has chalked up the night’s orders. Forty bowls of broth, one whole ox, six shallow graves.",
      "The great hall": "A red line on the wall map leads from the warrant forge to every front door in the valley.",
      "Ice cellar": "Wooden moulds in the ice hold impressions of the judge’s seal. A groove in each one matches the nick in his signet.",
    },
  },
} as const;

const patrols: Parameters<typeof wandering>[2][] = [
  [
    ["Drovers", "trader", "1d3"],
    ["Wolves", "normal_wolf", "1d4"],
    ["Toll thieves", "bandit", "2d4"],
    ["Scouts", "goblin", "2d4"],
    ["Boars", "boar", "1d2"],
    ["Pilgrims", "acolyte", "1d4"],
  ],
  [
    ["Reed cutters", "trader", "1d4"],
    ["Marsh patrol", "lizard_man", "2d4"],
    ["Toads", "toad_giant", "1d3"],
    ["Stirges", "stirge", "2d4"],
    ["Boars", "boar", "1d3"],
    ["Ogre", "ogre", "1d2"],
  ],
  [
    ["Mourners", "acolyte", "1d6"],
    ["Bailiffs", "skeleton", "2d6"],
    ["Ghouls", "ghoul", "1d4"],
    ["Gravediggers", "zombie", "2d4"],
    ["Robbers", "bugbear", "1d4"],
    ["Ogres", "ogre", "1d3"],
  ],
  [
    ["Deserters", "veteran_2", "1d4"],
    ["Pack hunters", "gnoll", "2d6"],
    ["Ogres", "ogre", "1d4"],
    ["Trolls", "troll", "1d2"],
    ["Giant", "hill_giant", "1d2"],
    ["Trackers", "bugbear", "2d4"],
  ],
];

// Each seal pays a full step on the class table. Loot and wilderness XP are
// optional, so missing a secret room never blocks the next leg.
const wages: Record<string, number[]> = {
  fighter: [4000, 8000, 16000, 32000],
  dwarf: [4400, 8200, 18000, 35000],
  elf: [8000, 16000, 32000, 56000],
  thief: [2400, 4800, 10400, 20000],
  cleric: [3000, 6000, 13000, 25000],
  magic_user: [5000, 10000, 20000, 40000],
  halfling: [4000, 8000, 16000, 32000],
};
const training = (i: number): Step[] =>
  Object.entries(wages).map(([cls, amount]) => ({
    do: "referee",
    command: { command_type: "award_xp", character_id: "@class:" + cls, amount: amount[i] },
  }));
const receipt = (id: string) => id + ".posted";
const when = (key: string) => ({ pattern: { pattern_type: "flag_set", key, value: true }, conditions: [] });

export function buildPostRoad(foes: ReadonlyMap<string, Foe>) {
  const doc = blankAdventure(NAME),
    p = payloadOf(doc),
    bx: Sidecar = emptySidecar(NAME);
  p.description =
    "Four bags of stolen mail, a judge who won’t stay buried and a royal decree declaring everyone dead. Ride the winter post through four towns, from level 3 to 7.";
  p.party = { min_size: 6, max_size: 6, min_level: 3, max_level: 7 };
  p.dungeons = [];
  p.town.name = "Rushwick";
  p.hooks = ["The post is three weeks late. This morning the post horse came home alone."];
  startMap(doc, { width: 12, height: 10, name: "The Winter Circuit" }, bx);
  const { region: r, towns } = p.setting!;
  towns[0].at = posts[0].home;
  for (const x of posts.slice(1)) addTown(p, x.home, x.town);
  const hexes = allHexes(12, 10);
  Object.assign(r, { rows, legend: LEGEND, charted: [] });
  bx.title = { subtitle: "Six couriers · Levels 3–7 · Four towns on the winter road", icon: "winter-post", credits: "Written for BX." };
  bx.ruleset = { combat_mode: "tactical", tactical_side_turns: "combatants" } as Sidecar["ruleset"];
  bx.start_text =
    "A riderless horse is eating the thatch off the Rushwick post office. Nell Two-Pence hands you a mailbag with the bottom cut out. “Six of you? Good. I’ve lost the last three couriers.” Speak to Nell, then follow the northern trail. Return each dispatch to its sender for training.";
  bx.events = [
    {
      id: "commission",
      name: "The winter circuit",
      trigger: { on: "start" },
      steps: [
        flag("commissioned"),
        note("Talk to Nell Two-Pence in Rushwick (0208). Follow the post road and return each recovered dispatch to its sender."),
      ],
    },
  ];
  bx.npcs = {};
  const roads: string[] = [];
  for (const [i, x] of posts.entries()) {
    const level = i + 3,
      town = towns[i]!,
      prev = posts[i - 1],
      next = posts[i + 1];
    const cells = hexes.filter((h) => {
      const north = Number(h.slice(2)) <= 4;
      const east = Number(h.slice(0, 2)) > (north ? 7 : 4);
      return (north ? 2 : 0) + (east ? 1 : 0) === i;
    });
    const table = wandering(x.id, x.land, patrols[i]!)!.table!;
    Object.assign(table, { min_level: level, max_level: level + 1 });
    r.zones.push({ id: x.id, hexes: cells as ZoneSpec["hexes"], chance_in_six: i ? 2 : 1, table });
    tellOf(bx, x.id, { name: x.land, levels: [level, level + 1], at: cells[1]! });
    if (prev) {
      const path = [prev.home, ...lineTo(r, prev.home, x.home)];
      layRoute(p, "road", path, "The Winter Post");
      roads.push(...path);
    }
    layRoute(p, "trail", [x.home, ...lineTo(r, x.home, x.at)], x.site + " track");
    const d = blankDungeon(x.id, x.site);
    d.description = x.about;
    p.dungeons.push(d);
    p.placement!.dungeons[x.id] = { at: x.at, charted: true, shown_when: null };
    const npc = "post-" + x.id;
    bx.npcs[npc] = { name: x.who, portrait: { preset: x.preset }, room: x.room };
    const route = x.site + " (" + x.at + "), level " + level + ". Return to " + x.who + " in " + x.town + " (" + x.home + ").";
    const onward = next ? "Follow the post road to " + next.town + " (" + next.home + "). Ask for " + next.who + "." : "The winter circuit is complete.";
    const paid = receipt(x.id);
    const close: Step[] = next
      ? []
      : [
          ask(
            "Orra lays the seal on the anvil. Who should keep it?",
            {
              "Strike it into four town seals": [
                note("Each town now signs its own letters."),
                say(npc, "“Four seals, four votes. I’ll need a bigger saddlebag.”"),
              ],
              "Give it to the couriers": [note("The great seal travels with the mail."), say(npc, "“Then every village will be the capital for a day.”")],
            },
            npc,
          ),
        ];
    bx.events.push({
      id: npc,
      name: x.who,
      trigger: { on: "action", where: { town: town.id }, label: "Visit " + x.who + " at the post" },
      repeatable: true,
      conditions: prev ? [has(receipt(prev.id))] : [],
      steps: [
        {
          do: "if",
          when: [has(paid)],
          then: [say(npc, onward)],
          else: [
            {
              do: "if",
              when: [has(siteDone(x.id))],
              then: [say(npc, x.answer), ...close, ...training(i), note(onward), say(npc, "The post pays for your training. " + onward), flag(paid)],
              else: [say(npc, x.request), say(npc, route), { do: "if", when: [lacks(x.id + ".brief")], then: [note(route, npc), flag(x.id + ".brief")] }],
            },
          ],
        },
      ],
    });
  }
  layRoute(p, "river", ["1207", "1108", "1008", "0908", "0807", "0708", "0608", "0609", "0610"], "The Inkwash");
  chart(p, roads, true);
  for (const [at, name, body] of [
    ["0407", "The Cracked Mile", "A post horn hangs from the milestone. A boy hiding in the ditch admits that he blew it and the toll men came running."],
    ["0804", "The Empty Saddle", "A grey mare stands beneath an ash tree. A letter stitched to the saddle asks whoever finds her to walk her home."],
  ] as const) {
    namePlace(p, bx, at, name);
    setMark(bx, "places", name, at === "0407" ? "stones" : "camp");
    const key = "rescue-" + at,
      town = towns[at === "0407" ? 0 : 3]!;
    bx.events.push(
      {
        id: key,
        name,
        trigger: { on: "hex", at },
        steps: [
          ask(body, {
            ["Take them to " + town.town.name]: [flag(key + ".help"), note("Return to " + town.town.name + " for the reward from " + name + ".")],
            "Leave supplies and move on": [note("You left food at " + name + ".")],
          }),
        ],
      },
      {
        id: key + "-return",
        name,
        trigger: { on: "town", town: town.id },
        conditions: [has(key + ".help")],
        steps: [
          {
            do: "text",
            text:
              at === "0407"
                ? "The boy’s mother checks his ears, counts his toes, then empties the village rescue fund into your hands. 250 gold."
                : "The post mare knows the stable door. Her rider limps out on a crutch with a purse of 250 gold and two lumps of sugar.",
          },
          coins(250),
        ],
      },
    );
  }
  for (const [i, x] of posts.entries()) {
    const settlement = buildSettlement(doc, bx, towns[i]!.id, { size: i === 3 ? "city" : i ? "town" : "village", seed: 41 + i });
    if (settlement.look) {
      switch (x.id) {
        case "rook":
          settlement.look.features = ["mill", "orchard"];
          break;
        case "vat":
          settlement.look.ground = "swamp";
          settlement.look.features = ["river", "market"];
          break;
        case "writ":
          settlement.look.ground = "hills";
          settlement.look.features = ["tower", "temple", "walls"];
          break;
        case "wax":
          settlement.look.ground = "snow";
          break;
      }
    }
    const s = buildSite(
      doc,
      bx,
      x.id,
      { kind: x.kind, holders: x.holders, size: i === 3 ? "large" : "middling", seed: 21 + i, levels: [3 + i, 4 + i], back: false },
      foes,
    );
    const chamber = chambers[x.id];
    const traces: Record<string, string> = chamber.traces;
    const dungeon = p.dungeons.find((d) => d.id === x.id)!;
    for (const level of dungeon.levels)
      for (const area of level.areas) {
        const field = bx.set_pieces?.[x.id + ":" + level.number + ":" + area.id];
        if (field) {
          field.rows = [...chamber.rows];
          field.notes = chamber.name;
          area.name = chamber.name;
          area.description = chamber.description;
        } else if (traces[area.name]) {
          area.description += " " + traces[area.name];
        }
      }
    // Site generation assumes gold alone funds most advancement. Here the
    // post pays for instruction, leaving a fifth of that hoard for supplies.
    for (const l of dungeon.levels)
      for (const a of l.areas)
        for (const f of a.features) {
          f.coins.gp = Math.floor(f.coins.gp / 5);
          f.coins.sp = Math.floor(f.coins.sp / 5);
          for (const v of f.valuables) v.value_gp = Math.max(1, Math.floor(v.value_gp / 5));
        }
    const won = bx.events!.find(
      (e) => s.built.events.includes(e.id) && e.trigger.on === "area" && e.steps.some((st) => st.do === "flag" && st.key === siteDone(x.id)),
    )!;
    won.steps.push(
      { do: "text", title: x.site, text: x.find, pic: { scene: "post_" + x.id } },
      note(x.find + " Take it to " + x.who + " in " + x.town + "."),
    );
  }
  p.quests.push({
    id: "winter-post",
    name: "The winter circuit",
    activation: when("commissioned"),
    failure: null,
    objectives: posts.map((x) => ({
      id: x.id,
      name: x.site + " (" + x.at + ") → " + x.who + ", " + x.town + " (" + x.home + ")",
      when: when(receipt(x.id)),
      hidden: false,
      reveal_when: null,
      narrative: null,
    })),
    completion: "all",
    concludes_adventure: true,
    wins_on: "completion",
    rewards: [],
    narrative: {
      refusal: "",
      success: "",
      fired: "",
      offer: "Carry the winter post.",
      progress: "",
      completion: "By dawn every chimney in the valley is smoking. The dead have got up to make breakfast.",
      failure: "",
      journal: "",
      guidance: "",
      speaker: "",
    },
  } as unknown as QuestSpec);
  return { doc, bx };
}
