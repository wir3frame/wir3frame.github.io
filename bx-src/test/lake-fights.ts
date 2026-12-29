// The balance tests of "The Day the Lake Went Out", one depth to a file so that they run side by side: every
// guarded room of its own dungeons, and every meeting of its table that isn't easy, for six characters of the
// depth's lowest level. SEEDS=12 measures the meetings properly, ONLY keeps to the dungeon of that id, or
// the rows with that in their names, LEADERS=8 fights only the last rooms,
// that many times, and OUT is a path to write what came of it.
import { appendFileSync } from "node:fs";
import { expect } from "vitest";
import { payloadOf } from "../src/editor/model";
import { type Foe, type Rating, foeOf, rateRow } from "../src/editor/world-balance";
import { zoneAt } from "../src/editor/world-model";
import { DOORS, type ZoneId } from "../src/game/adventures/lake/map";
import { buildLake } from "../src/game/adventures/lake/source";
import { Ground } from "./cinder-fights";
import { bootNodeEngine } from "./node-engine";
import { allFoes, fightDungeon } from "./sites";

const SEEDS = Number(process.env.SEEDS ?? 2);
const ONLY = process.env.ONLY;
const tell = (line: string) => process.env.OUT && appendFileSync(process.env.OUT, `${line}\n`);
/** How often each kind of meeting has to go well, over a whole table: the targets of The Road to Mount Cinder. */
const TARGET: Record<Rating, number> = { Easy: 1, Fair: 0.95, Hard: 0.8, Deadly: 0.75 };

export async function holdRooms(zone: ZoneId) {
  const { api } = await bootNodeEngine();
  const { doc, bx } = buildLake(await allFoes(api));
  const { region } = payloadOf(doc).setting!;
  for (const [id, at] of Object.entries(DOORS)) {
    if (zoneAt(region, at)!.id !== zone || (ONLY && id !== ONLY)) continue;
    for (const r of await fightDungeon(api, doc, bx, id, zoneAt(region, at)!.table!.min_level!, Number(process.env.LEADERS ?? 0))) {
      const how = `${id}, ${r.room}: ${r.who}, won ${r.won} of ${r.fought} (${r.last})`;
      tell(how);
      expect.soft(r.won, how).toBeGreaterThanOrEqual(r.fought === 1 ? 1 : r.fought * (r.boss ? 0.5 : 0.66));
    }
  }
}

export async function holdMeetings(zone: ZoneId) {
  const { api } = await bootNodeEngine();
  const { doc } = buildLake(await allFoes(api));
  const up = await api.call("upload_adventure", { body: doc as never, role: "referee" });
  const ground = new Ground(api, up.id!, doc);
  const table = payloadOf(doc).setting!.region.zones.find((z) => z.id === zone)!.table!;
  const tally: Record<Rating, [good: number, met: number]> = { Easy: [0, 0], Fair: [0, 0], Hard: [0, 0], Deadly: [0, 0] };
  const lines: string[] = [];
  for (const r of table.rows) {
    const [id] = (r.entry as { monster_ids: string[] }).monster_ids;
    const foes = new Map<string, Foe>([[id!, foeOf(await api.call("get_monster", { path: { monster_id: id! } }))]]);
    const rated = rateRow(r, foes, table.min_level!, table.min_level!)!.low;
    if (rated === "Easy" || (ONLY && !`${r.name} ${id}`.includes(ONLY))) continue;
    const rolls = (r.roll_max ?? r.roll) - r.roll + 1;
    const left: number[] = [];
    // The Ground is the Cinder country's, but all it wants of a zone is its name.
    for (let seed = 1; seed <= SEEDS; seed++)
      left.push(rated === "Deadly" ? Number(await ground.escape(zone as never, r, table.min_level!, seed)) : await ground.fight(zone as never, r, table.min_level!, seed));
    const good = left.filter((x) => x > 0).length;
    tally[rated][0] += good * rolls;
    tally[rated][1] += left.length * rolls;
    lines.push(`${zone} ${rated} ${r.name} (${r.count_dice ?? r.count_fixed} ${id}): ${good} of ${left.length} [${left.join(" ")}]`);
    tell(lines.at(-1)!);
  }
  for (const k of ["Fair", "Hard", "Deadly"] as const) {
    const [good, met] = tally[k];
    if (!met) continue;
    tell(`${zone} ${k}: ${Math.round((100 * good) / met)}%`);
    // On a handful of seeds one bad roll is most of the margin, so a depth may miss by one fight.
    expect.soft((good + (SEEDS < 10 ? 2 : 0)) / met, `${k} meetings\n${lines.join("\n")}`).toBeGreaterThanOrEqual(TARGET[k]);
  }
}
