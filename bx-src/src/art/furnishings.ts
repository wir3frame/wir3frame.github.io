// Stonework in fractions of a 5-foot square and the wall height. Both cameras
// project these courses. They never add a blocked square or change a prop ID.
import type { RGB, Wallset } from "../view3d/wallset";
type Course = [inset: number, bottom: number, top: number, colour: RGB, joined?: boolean];
const brass: RGB = [181, 134, 62],
  glass: RGB = [35, 39, 49],
  bone: RGB = [191, 181, 153];

export function coursesFor(kind: string, room: string | undefined, ws: Wallset): Course[] | null {
  const { stone, iron, wood, woodDark } = ws;
  switch (kind) {
    case "pillar": {
      const trim = room === "blackspur:1:warlord-hall" ? iron : room === "ember-deep:1:ash-sanctum" ? brass : stone;
      return [
        [0.11, 0, 0.08, stone],
        [0.18, 0.08, 0.13, trim],
        [0.26, 0.13, 0.82, stone],
        [0.21, 0.82, 0.86, trim],
        [0.19, 0.86, 0.93, stone],
        [0.12, 0.93, 1, stone],
      ];
    }
    case "altar": {
      if (room === "barrow:1:aldermere-tomb")
        return [
          [0.06, 0, 0.07, stone, true],
          [0.13, 0.07, 0.33, iron, true],
          [0.07, 0.33, 0.38, bone, true],
          [0.14, 0.38, 0.42, stone, true],
          [0.26, 0.42, 0.46, bone],
        ];
      if (room === "ember-deep:1:ash-sanctum")
        return [
          [0.04, 0, 0.07, glass, true],
          [0.15, 0.07, 0.29, glass, true],
          [0.1, 0.29, 0.31, brass, true],
          [0.04, 0.31, 0.36, glass, true],
          [0.29, 0.36, 0.39, brass],
          [0.34, 0.39, 0.405, glass],
        ];
      const slab = room === "ember-deep:1:hall-of-the-bound" ? brass : stone;
      return [
        [0.08, 0, 0.06, slab, true],
        [0.16, 0.06, 0.27, stone, true],
        [0.09, 0.27, 0.29, iron, true],
        [0.04, 0.29, 0.35, slab, true],
      ];
    }
    case "crate":
      if (room === "undercroft:1:rat-throne")
        return [
          [0.18, 0, 0.23, woodDark],
          [0.08, 0.23, 0.3, wood],
          [0.28, 0.3, 0.61, woodDark],
          [0.22, 0.61, 0.66, bone],
        ];
      if (room === "varnholt:1:varn-solar")
        return [
          [0.1, 0, 0.22, woodDark],
          [0.08, 0.22, 0.26, brass],
          [0.1, 0.26, 0.32, wood],
          [0.16, 0.32, 0.36, wood],
        ];
      break;
    case "barrel":
      if (room === "thornwood:1:nettle-hut")
        return [
          [0.14, 0, 0.09, woodDark],
          [0.12, 0.09, 0.25, [186, 133, 51]],
          [0.16, 0.25, 0.34, [202, 157, 73]],
          [0.23, 0.34, 0.41, [225, 176, 84]],
          [0.34, 0.41, 0.45, wood],
        ];
      break;
    case "statue":
      return [
        [0.09, 0, 0.1, stone],
        [0.15, 0.1, 0.14, iron],
        [0.25, 0.14, 0.41, stone],
        [0.28, 0.41, 0.54, stone],
        [0.21, 0.54, 0.6, stone],
        [0.37, 0.6, 0.65, iron],
        [0.32, 0.65, 0.78, stone],
        [0.3, 0.78, 0.805, iron],
      ];
  }
  return null;
}
