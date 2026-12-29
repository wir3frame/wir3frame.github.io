import { expect, it } from "vitest";
import { PLACES } from "../src/game/adventures/lake/places";
import { JOBS, READINGS } from "../src/game/adventures/lake/tales";
import { company, finish, read } from "./lake-company";

it("doesn't run ahead of itself for a company that finds everything", async () => {
  const g = await company();
  g.game.first = true;
  const levels: number[][] = [];
  for (const [i, r] of READINGS.entries()) {
    for (const j of JOBS.filter((x) => r.sites.includes(x.site) && x.asked)) {
      await g.town(j.asked!.town);
      await g.talk(`${j.site}-job`, "We'll do it.");
    }
    for (const x of PLACES) if (i === PLACES.indexOf(x) % 4) await g.goTo(x.at);
    await read(g, i, r.sites, true);
    for (const j of JOBS.filter((x) => r.sites.includes(x.site) && x.asked)) {
      await g.town(j.asked!.town);
      await g.talk(`${j.site}-job`);
      expect(g.flag(`${j.site}.paid`), j.site).toBe(true);
    }
    levels.push(g.levels());
    expect(Math.min(...g.levels()), r.name).toBeGreaterThanOrEqual(i + 4);
    expect(Math.max(...g.levels()), `${r.name}: ${JSON.stringify(levels)}`).toBeLessThanOrEqual(i + 5);
  }
  await finish(g, 1, true);
  expect(g.levels(), JSON.stringify(g.game.v.party.map((m) => [m.class_id, m.level, m.xp]))).toEqual(Array(6).fill(7));
}, 300_000);
