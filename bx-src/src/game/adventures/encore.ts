import type { Expedition } from "./expedition";
export const encore: Expedition = {
  id: "encore",
  level: 4,
  title: "One Last Bow",
  town: "Vesper Cross",
  icon: "skull",
  style: "crypt",
  dungeon: "The Mourning Playhouse",
  intro:
    "The dead have been performing a mystery play under the churchyard for sixty years. Yesterday the box office started selling tickets to the living. This morning every buyer was missing, except for a neat pair of shoes.",
  lair: "The playhouse was built into a family vault. The ushers seat the audience, the chorus steals their breath and the stagehands sew it into the leading lady’s shroud. As long as she wears the final mask, the play starts over at midnight.",
  boss: ["mummy", "Duchess Arabel", "The curtain rises on a duchess swathed in ancient playbills. A silver mask applauds with teeth of its own."],
  proof: "The final mask",
  patron: [
    "lucan",
    "Lucan Vale",
    "minstrel",
    "the old stage door",
    "I wrote the last verse. Arabel refuses to sing it. Get the final mask out of her hoard and we can give those poor souls a proper ending.",
    "The wings meet at centre stage. Enchanted weapons will serve you best. Look in the cloakroom for a blade from a knight’s funeral.",
    "Listen. That’s the end of the song. I’ve spent sixty years trying to imagine the sound of the silence after it.",
  ],
  map: ["HJG", "E.F", "BCD", "I.A"],
  paths: "A-D D-C C+B B-I B+E E-H H+J D+F F-G G-J",
  patrol: [
    ["Ushers", "skeleton", "1d4"],
    ["Stagehands", "zombie", "1d3"],
    ["Understudies", "ghoul", "1d2"],
  ],
  gossip: [
    "The old critic said it was the first performance he’d ever seen where the audience died before the actors.",
    "A ticket punched with a crescent admits the bearer to the orchestra pit. The other kind admits you to the orchestra.",
    "Arabel never allows a mirror backstage. The real duchess was buried without her mask.",
  ],
  rooms: {
    A: {
      name: "Subscribers’ stair",
      description:
        "Every step is a grave slab. A brass hand points north to the stalls. Below it a warning asks that patrons refrain from breathing during the overture.",
      plan: "S..S/..../..../*..,",
    },
    B: {
      name: "The stalls",
      description: "The ushers are seating a full house of skulls. Tattered velvet ropes keep the best rows clear for the next coachload.",
      plan: "P.%..P/.=..=./.=..=./....../P.%..P",
      foes: [
        ["skeleton", 6],
        ["zombie", 3],
      ],
      loot: [10, "Pearl buttons"],
    },
    C: {
      name: "Cloakroom",
      description: "The dead check their flesh here. A silvered sword hangs from a hook under a cloak embroidered with the sun.",
      plan: "*...X/..~../...../X..,T",
      loot: [8, "Lapis brooches", "sword_plus_1_plus_3_vs_undead"],
    },
    D: {
      name: "Box office",
      description: "Clerks with empty sleeves count teeth in a shallow tray. Each ticket is punched with a crescent or a little coffin.",
      plan: "T..P/..../*..~/X..T",
      foes: [
        ["skeleton", 4],
        ["ghoul", 2],
      ],
      loot: [11, "Onyx tickets", "potion_of_healing"],
    },
    E: {
      name: "Scenery dock",
      description:
        "Papier-mâché clouds float on strings above the scene shifters. An ancient thunder sheet hangs from a chain looped through the lid of the prop trunk.",
      plan: "X...X/~..../...../,.~../O...P",
      foes: [
        ["zombie", 5],
        ["ogre", 1],
      ],
      loot: [13, "Rock crystal hailstones", undefined, "trap"],
    },
    F: {
      name: "Dressing room",
      description: "A silver mirror has been hung face to the wall. A glass slipper taps impatiently at the cracked end of the dressing table.",
      plan: "S..B/..../...*/T..=",
      loot: [5, "Rose diamonds", undefined, "hidden"],
    },
    G: {
      name: "Stage right",
      description:
        "Pale understudies rehearse a scream in three parts. A mouth in the wall counts them in. Far above, a row of empty nooses awaits the curtain call.",
      plan: "B..~./..%../...../.*..P/S...B",
      foes: [
        ["ghoul", 3],
        ["skeleton", 4],
      ],
      loot: [14, "Bloodstone cameos"],
    },
    H: {
      name: "Stage left",
      description: "An iron prompter looks up from a book bound in seat leather. Stagehands feed lines of brass type through the slot in its throat.",
      plan: "T...B/..*../...../...~./P...X",
      foes: [
        ["iron_living_statue", 2],
        ["zombie", 3],
      ],
      loot: [10, "Spessartine initials"],
    },
    I: {
      name: "Orchestra pit",
      description:
        "A dozen living musicians hang by their puppet strings. A wheel marked CURTAIN sits beside a second marked BOW. The violist shakes his head at the first.",
      plan: "~...~/...../T..../..%../B...B",
      loot: [7, "Amber tuning pegs"],
    },
    J: {
      name: "The revolving stage",
      description:
        "Two painted moons revolve around an open tomb. In the royal box, the stolen audience mouths the same word over and over. Beneath the footlights a silver mask waits for its wearer.",
      plan: "B..S..B/.P...P./..%.%../~.....~/.B...B./...=.../P.....P",
      foes: [
        ["boss", 1],
        ["skeleton", 5],
        ["zombie", 2],
      ],
      loot: [22, "Black star sapphires", "mace_plus_2"],
    },
  },
  jobs: [
    {
      title: "The missing downbeat",
      patron: [
        "ivo",
        "Ivo the violist",
        "lord",
        "the tavern stage",
        "My brother took my place in the orchestra pit. We’re twins. Please make sure you save the one with the violin.",
        "Bow before the curtain. A bow lowers the strings. The curtain cuts them.",
        "My brother’s home. He’s promised me the next sixty years off.",
      ],
      boon: { supply: "holy_water" },
      room: "I",
      action: "Lower the orchestra",
      prompt: "The musicians swing a little higher on every beat. Which wheel turns first?",
      choices: ["Bow", "Curtain"],
      success: "The strings unwind and the orchestra files out, playing very softly. The violist slips you the chapel’s last vial of holy water.",
      failure: "A blade glints overhead. The conductor signals a frantic rest.",
    },
    {
      title: "A face of her own",
      patron: [
        "linen",
        "Sister Linen",
        "priestess",
        "the mortuary chapel",
        "Arabel was my grandmother. Let her look in the dressing room mirror once without her mask. I want to remember her face.",
        "Turn the glass to the empty chair. No living person should stand in front of it.",
        "She had my nose. I’d wondered where it came from.",
      ],
      boon: { reveal: "F" },
      room: "F",
      action: "Turn the silver mirror",
      prompt: "Someone has placed fresh violets on a chair. A second bunch rests at your feet.",
      choices: ["Face the chair", "Look into the glass"],
      success:
        "A tired woman in a violet dress smiles and leaves a miniature in the frame. She points to a hidden compartment in the dressing table.",
      failure: "You see a very good likeness of yourself, some years after your funeral.",
    },
  ],
};
