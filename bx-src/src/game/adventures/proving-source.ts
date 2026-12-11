// The Proving Grounds: a one-level test module for tactical magic (TACTICAL-PLAN.md T5). A long hall
// with a set-piece room off it for each thing the grid must draw: a crowd of goblins for fire ball, a
// gallery of orcs in a row for lightning bolt, kobolds round a hobgoblin for sleep, gnolls for web,
// zombies for flasks of oil and holy water, and a troll that gets back up unless it's burnt (its kobold
// keepers keep the battle going while it lies there, so there's a turn to burn the body).
//
// It isn't installed in the game. test/magic.test.ts builds it and fights in it, giving the party the
// scrolls, wands and flasks it needs by referee command.
import type { AdventureDocument } from "../../engine/api";
import { blankAdventure, payloadOf } from "../../editor/model";
import { emptySidecar } from "../../module/bxmod";
import type { Sidecar } from "../../module/sidecar";
import { draw, enc } from "./sunstone-source";

export const PROVING_NAME = "The Proving Grounds";
export const PROVING_DUNGEON = "grounds";

/** Each set piece: its room, and the cell in the hall the party steps into it from. */
export const SET_PIECES = {
  "fire-hall": { from: [2, 3], dir: "north" },
  "sleep-dorm": { from: [8, 3], dir: "north" },
  "web-pit": { from: [14, 3], dir: "north" },
  "oil-crypt": { from: [2, 5], dir: "south" },
  "troll-den": { from: [8, 5], dir: "south" },
  "bolt-gallery": { from: [14, 5], dir: "south" },
} as const satisfies Record<string, { from: [number, number]; dir: string }>;
export type SetPiece = keyof typeof SET_PIECES;

export function buildProving(): { doc: AdventureDocument; bx: Sidecar } {
  const doc = blankAdventure(PROVING_NAME);
  const p = payloadOf(doc);
  p.description = "A hall of practice rooms for trying out spells, wands and flasks on the battle grid.";
  p.party = { min_level: 1, max_level: 14, min_size: 1, max_size: 6 };
  const d = p.dungeons[0]!;
  d.id = PROVING_DUNGEON;
  d.name = "The Proving Grounds";
  d.description = "A long hall with a set piece behind each opening.";
  p.town.travel_turns = { [PROVING_DUNGEON]: 1 };
  const l = d.levels[0]!;
  l.name = "The Hall of Trials";
  l.description = "A long, straight hall, with six rooms opening off it.";
  const bx = emptySidecar(p.name);
  bx.levels = { [`${PROVING_DUNGEON}:1`]: { wallset: "castle" } };
  draw(
    l,
    [
      "FFFF..SSSS..WWWW....",
      "FFFF..SSSS..WWWW....",
      "FFFF..SSSS..WWWW....",
      "..#.....#.....#.....",
      "####################",
      "..#.....#.....#.....",
      "OOOO..TTTT..LLLLLLLL",
      "OOOO..TTTT..........",
      "OOOO..TTTT..........",
    ],
    {
      F: {
        id: "fire-hall",
        name: "The fire hall",
        description: "Goblins crowd a scorched hall: a target for fire ball.",
        encounter: enc([["goblin", 8]], { fixed: true, stance: "attacks", feet: 20 }),
      },
      S: {
        id: "sleep-dorm",
        name: "The dormitory",
        description: "Kobolds snore around a hobgoblin sergeant: sleep takes the weakest first.",
        encounter: enc(
          [
            ["kobold", 6],
            ["hobgoblin", 1],
          ],
          { fixed: true, stance: "attacks", feet: 20 },
        ),
      },
      W: { id: "web-pit", name: "The web pit", description: "Gnolls in a narrow room: a web holds them.", encounter: enc([["gnoll", 4]], { fixed: true, stance: "attacks", feet: 20 }) },
      O: {
        id: "oil-crypt",
        name: "The oil crypt",
        description: "Zombies, slow and dry: oil burns them, holy water scalds them.",
        encounter: enc([["zombie", 3]], { fixed: true, stance: "attacks", feet: 20 }),
      },
      T: {
        id: "troll-den",
        name: "The troll den",
        description: "A worn-down troll (12 hit points) that gets back up unless it's burnt, and its kobold keepers, who keep the fight going while it's down.",
        encounter: enc(
          [
            ["troll", 1, [12]],
            ["kobold", 4],
          ],
          { fixed: true, stance: "attacks", feet: 20 },
        ),
      },
      L: {
        id: "bolt-gallery",
        name: "The bolt gallery",
        description: "Orcs in a long gallery, in a row for lightning bolt.",
        encounter: enc([["orc", 5]], { fixed: true, stance: "attacks", feet: 20 }),
      },
    },
    [
      [2, 2, "south", "open"],
      [8, 2, "south", "open"],
      [14, 2, "south", "open"],
      [2, 6, "north", "open"],
      [8, 6, "north", "open"],
      [14, 6, "north", "open"],
    ],
    bx.levels[`${PROVING_DUNGEON}:1`]!,
  );
  l.entrance = [19, 4];
  return { doc, bx };
}
