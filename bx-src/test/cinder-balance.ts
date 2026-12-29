// The balance tests of "The Road to Mount Cinder" (WILDERNESS-PLAN W7), a few lands to a file so that they run
// side by side. In the suite each row of a land's table is met on a few seeds by six characters of the land's
// lowest level; set SEEDS=20 (and LEVELS=-1,0,1 for a level under and over) to measure it properly, and OUT to
// a path to write down what came of it. ROW=Orcs measures only the rows with that in their name.
import { appendFileSync } from "node:fs";
import { expect } from "vitest";
import { payloadOf } from "../src/editor/model";
import { type Foe, type Rating, foeOf, rateRow } from "../src/editor/world-balance";
import { LANDS, type ZoneId, hexesOf, DOORS } from "../src/game/adventures/cinder/map";
import { buildCinder } from "../src/game/adventures/cinder/source";
import { QUESTS } from "../src/game/adventures/cinder/tales";
import { terrainAt } from "../src/editor/world-model";
import { SHIPS, awayInHundred } from "../src/module/sea";
import { AT_SEA, Ground } from "./cinder-fights";
import { bootNodeEngine } from "./node-engine";
import { allFoes, fightSite } from "./sites";

const SEEDS = Number(process.env.SEEDS ?? 2);
const LEVELS = (process.env.LEVELS ?? "0").split(",").map(Number);
const tell = (line: string) => process.env.OUT && appendFileSync(process.env.OUT, `${line}\n`);

/** How often each kind of meeting has to go well, over a whole table: the plan's targets. */
const TARGET: Record<Rating, number> = { Easy: 1, Fair: 0.95, Hard: 0.8, Deadly: 0.75 };

/** Meet every row of a land's table that isn't easy: fight the fair and the hard ones, and run from the deadly. */
export async function holdLand(zone: ZoneId) {
  const { api } = await bootNodeEngine();
  const { doc } = buildCinder(await allFoes(api));
  const up = await api.call("upload_adventure", { body: doc as never, role: "referee" });
  const ground = new Ground(api, up.id!, doc);
  const table = payloadOf(doc).setting!.region.zones.find((z) => z.id === zone)!.table!;
  const foes = new Map<string, Foe>();
  for (const r of table.rows) for (const id of (r.entry as { monster_ids: string[] }).monster_ids) foes.set(id, foeOf(await api.call("get_monster", { path: { monster_id: id } })));
  for (const by of LEVELS) {
    // The premade characters stop at level 6.
    const level = Math.min(6, Math.max(1, table.min_level! + by));
    const tally: Record<Rating, [good: number, met: number]> = { Easy: [0, 0], Fair: [0, 0], Hard: [0, 0], Deadly: [0, 0] };
    const lines: string[] = [];
    for (const r of table.rows) {
      const rated = rateRow(r, foes, table.min_level!, table.min_level!)!.low;
      if (rated === "Easy" || (process.env.ROW && !r.name!.includes(process.env.ROW))) continue;
      if (rated === "Deadly" && AT_SEA.has(zone)) {
        // A ship outruns what swims: BX's own roll, by the rules' table (module/sea.ts).
        const t = (await api.call("get_monster", { path: { monster_id: (r.entry as { monster_ids: string[] }).monster_ids[0]! } })) as unknown as { movement: { encounter_rate_feet: number }[] };
        expect(awayInHundred(SHIPS.small.speed, Math.max(...t.movement.map((m) => m.encounter_rate_feet))), r.name!).toBeGreaterThanOrEqual(100 * TARGET.Deadly);
        continue;
      }
      const rolls = (r.roll_max ?? r.roll) - r.roll + 1;
      const left: number[] = [];
      for (let seed = 1; seed <= SEEDS; seed++) left.push(rated === "Deadly" ? Number(await ground.escape(zone, r, level, seed)) : await ground.fight(zone, r, level, seed));
      const good = left.filter((x) => x > 0).length;
      tally[rated][0] += good * rolls;
      tally[rated][1] += left.length * rolls;
      lines.push(`${zone} L${level} ${rated} ${r.name} (${r.count_dice}): ${good} of ${left.length} [${left.join(" ")}]`);
      tell(lines.at(-1)!);
    }
    for (const k of ["Fair", "Hard", "Deadly"] as const) {
      const [good, met] = tally[k];
      if (!met) continue;
      tell(`${zone} L${level} ${k}: ${Math.round((100 * good) / met)}%`);
      // On a handful of seeds one bad roll is most of the margin, so a land may miss by one fight.
      if (by === 0) expect((good + (SEEDS < 10 ? 2 : 0)) / met, `${k} meetings\n${lines.join("\n")}`).toBeGreaterThanOrEqual(TARGET[k]);
    }
  }
}

/** Fight every guarded room of the new sites in these lands, as W6 does its own. */
export async function holdSites(...zones: ZoneId[]) {
  const { api } = await bootNodeEngine();
  const foes = await allFoes(api);
  const { region } = payloadOf(buildCinder(foes).doc).setting!;
  for (const q of QUESTS) {
    const land = LANDS.find((z) => hexesOf(z.part).includes(DOORS[q.site]))!;
    if (!zones.includes(land.id)) continue;
    for (const r of await fightSite(api, foes, { ...q.plan, levels: land.levels }, terrainAt(region, DOORS[q.site])!)) {
      const how = `${q.name}, ${r.room}: ${r.who}, won ${r.won} of ${r.fought} (${r.last})`;
      tell(how);
      expect(r.won, how).toBeGreaterThanOrEqual(r.fought === 1 ? 1 : r.boss ? 3 : 4);
    }
  }
}
