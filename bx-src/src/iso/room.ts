// The engine sends an arena in local squares. Draw its rock surround as cutaway
// walls without changing any obstacle, exit or movement data in the tactical view.
import type { IsoField, Side, Square } from "./iso";
import type { CompiledSetPiece } from "../module/setpiece";
import { edgeKeyOf } from "../module/setpiece-place";

export function roomShell(piece: CompiledSetPiece) {
  const { width, height, blocked, exits } = piece.battlefield;
  const openings = new Set(exits);
  const props = new Set(piece.props.map((p) => String(p.square)));
  const rock = new Set(blocked.map(String).filter((s) => !props.has(s)));
  const rim = new Set<string>();
  const queue: Square[] = [];
  const steps: [Side, number, number][] = [
    ["north", 0, -1],
    ["west", -1, 0],
    ["south", 0, 1],
    ["east", 1, 0],
  ];
  function visit(x: number, y: number) {
    const key = x + "," + y;
    if (rock.has(key) && !rim.has(key)) {
      rim.add(key);
      queue.push([x, y]);
    }
  }
  for (const [x, y] of blocked)
    if (!x || !y || x === width - 1 || y === height - 1) visit(x, y);
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [, dx, dy] of steps) visit(x + dx, y + dy);
  }
  const walls: NonNullable<IsoField["walls"]> = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (rim.has(x + "," + y)) continue;
      for (const [side, dx, dy] of steps) {
        const a = x + dx,
          b = y + dy;
        if (
          a >= 0 &&
          b >= 0 &&
          a < width &&
          b < height &&
          !rim.has(a + "," + b)
        )
          continue;
        if (!openings.has(edgeKeyOf(x, y, side)))
          walls.push({ square: [x, y], side });
      }
    }
  return { walls, rim };
}
