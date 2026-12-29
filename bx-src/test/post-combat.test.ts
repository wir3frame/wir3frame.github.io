import { it, expect } from "vitest";
import { bootNodeEngine } from "./node-engine";
import { allFoes, fightSite } from "./sites";
import { posts, buildPostRoad } from "../src/game/adventures/post-road";
import { terrainAt } from "../src/editor/world-model";
import { payloadOf } from "../src/editor/model";

it("can beat each guarded room of the winter circuit at its entry level", async () => {
  const { api } = await bootNodeEngine();
  const foes = await allFoes(api);
  const { doc, bx } = buildPostRoad(foes);
  const failures: string[] = [];
  for (const post of posts) {
    const terrain = terrainAt(payloadOf(doc).setting!.region, post.at)!;
    const field = Object.entries(bx.set_pieces!).find(([key]) => key.startsWith(post.id + ":"))![1];
    const results = await fightSite(api, foes, bx.sites![post.id]!, terrain, field);
    expect(results.some((r) => r.boss)).toBe(true);
    for (const r of results) {
      if (r.won < (r.fought === 1 ? 1 : r.boss ? 3 : 4)) failures.push(post.site + " " + r.room + " " + r.who + " " + r.won + "/" + r.fought);
    }
  }
  expect(failures).toEqual([]);
}, 600000);
