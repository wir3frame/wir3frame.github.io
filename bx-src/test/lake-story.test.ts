import { expect, it } from "vitest";
import { known } from "../src/game/adventures/lake/places";
import { READINGS } from "../src/game/adventures/lake/tales";
import { company, finish, read } from "./lake-company";

it("takes them from third level to seventh on the readings alone, any two leaves of three", async () => {
  const g = await company();
  expect(g.levels()).toEqual(Array(6).fill(3));
  for (const [i, r] of READINGS.entries()) {
    expect(g.flag(known("plug")), "too soon for the plug").toBeUndefined();
    await read(g, i, r.sites.slice(-2), false);
    expect(g.levels(), r.name).toEqual(Array(6).fill(i + 4));
  }
  await finish(g, 0, false);
}, 300_000);

it("comes out the same from the bottom up", async () => {
  const g = await company();
  for (const i of [2, 3, 1, 0]) {
    expect(g.flag(known("plug"))).toBeUndefined();
    await read(g, i, READINGS[i]!.sites.slice(0, 2), false);
  }
  expect(g.levels()).toEqual(Array(6).fill(7));
  await finish(g, 2, false);
}, 300_000);
