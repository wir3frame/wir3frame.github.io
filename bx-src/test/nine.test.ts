// Six characters and three hirelings in every set piece of the bundled adventures: all nine have to
// find a place on the field when the battle opens, and push no monster off it.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { AnyCommand, BxApi } from "../src/engine/api";
import type { AreaSpec } from "../src/engine/bxapi";
import { quickPartyCommand, rulesetFor, tacticalOf } from "../src/game/tactical";
import { unpack } from "../src/module/bxmod";
import { sendAsReferee } from "../src/module/runtime";
import { closeSetPieceCells } from "../src/module/setpiece-place";
import { hireHands } from "./company";
import { openBattle } from "./expedition-battle";
import { bootNodeEngine } from "./node-engine";
import { premadeParty, SIX } from "./premade-party";

async function openAll(name: string, part = 0, parts = 1) {
  const { api } = await bootNodeEngine();
  const { adventure, bx } = unpack(readFileSync(new URL(`../src/game/adventures/${name}.bxmod.json`, import.meta.url), "utf8"));
  const doc = closeSetPieceCells(adventure, bx);
  const info = await api.call("upload_adventure", { body: doc as never, role: "referee" });
  const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: await premadeParty(api, SIX), seed: 1, ruleset: rulesetFor(bx.ruleset) } as never });
  await hireHands(api, s.id);
  const save = await api.call("save_session", { path: { session_id: s.id }, body: { label: "start" } });
  const rooms: { dungeon: string; level: number; area: AreaSpec }[] = [];
  for (const d of (doc.payload as unknown as { dungeons: { id: string; levels: { number: number; areas: AreaSpec[] }[] }[] }).dungeons)
    for (const l of d.levels) for (const area of l.areas) if (area.encounter && bx.set_pieces?.[`${d.id}:${l.number}:${area.id}`]) rooms.push({ dungeon: d.id, level: l.number, area });
  const out: string[] = [];
  for (const r of rooms.filter((_, i) => i % parts === part)) out.push(`${r.area.id}: ${await one(api, save.id, r, bx)}`);
  return { out, count: rooms.length };
}

async function one(api: BxApi, save_id: string, r: { dungeon: string; level: number; area: AreaSpec }, bx: Parameters<typeof openBattle>[4]) {
  const s = await api.call("restore_save", { path: { save_id }, body: {} as never });
  const failed = await openBattle(api, s.id, r.dungeon, r.area, bx, r.level);
  if (failed) return failed;
  const v = await api.call("get_player_view", { path: { session_id: s.id } });
  const t = tacticalOf(v)!;
  const names = v.party.filter((m) => t.waiting.includes(m.id)).map((m) => m.name);
  const foes = t.waiting.length - names.length;
  await api.call("delete_session", { path: { session_id: s.id } });
  return names.length || foes ? `${names.length} members and ${foes} monsters waiting` : "all placed";
}

it.each([["blackspur"], ["wardstones", 0, 2], ["wardstones", 1, 2], ["lowwater"], ["honeycomb"], ["encore"], ["stormrent"], ["longyear"]] as [string, number?, number?][])(
  "%s: nine fit in every set piece",
  async (name, part, parts) => {
    const { out, count } = await openAll(name, part, parts);
    expect(count).toBeGreaterThan(5);
    expect(out.filter((x) => !x.endsWith("all placed"))).toEqual([]);
  },
  240_000,
);

it("nine meet a patrol in Blackspur's corridors: those with no room file in, and Quick plays the fight to its end", async () => {
  const { api } = await bootNodeEngine();
  const { adventure, bx } = unpack(readFileSync(new URL("../src/game/adventures/blackspur.bxmod.json", import.meta.url), "utf8"));
  const info = await api.call("upload_adventure", { body: closeSetPieceCells(adventure, bx) as never, role: "referee" });
  const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: await premadeParty(api, SIX), seed: 1, ruleset: rulesetFor(bx.ruleset) } as never });
  await hireHands(api, s.id);
  const save = await api.call("save_session", { path: { session_id: s.id }, body: { label: "start" } });
  const l = (adventure.payload as unknown as { dungeons: { levels: { edges: Record<string, { door?: unknown }>; areas: AreaSpec[] }[] }[] }).dungeons[0]!.levels[0]!;
  const rooms = new Set(l.areas.flatMap((a) => a.cells.map(String)));
  // The corridor squares are those an open edge touches, outside every room.
  const cells = new Set<string>();
  for (const k of Object.keys(l.edges)) {
    const [x, y] = k.split(":")[0]!.split(",").map(Number) as [number, number];
    for (const c of [`${x},${y}`, k.endsWith("north") ? `${x},${y - 1}` : `${x - 1},${y}`]) if (!rooms.has(c)) cells.add(c);
  }
  const results: string[] = [];
  const open = (x: number, y: number, dx: number, dy: number) => {
    const e = l.edges[dx ? `${Math.max(x, x + dx)},${y}:west` : `${x},${Math.max(y, y + dy)}:north`];
    return !!e && !e.door;
  };
  let most = 0;
  // Every other square, facing each way a party could be walking.
  const spots = [...cells]
    .sort()
    .filter((_, i) => i % 2 === 0)
    .flatMap((c) => {
      const [x, y] = c.split(",").map(Number) as [number, number];
      return (
        [
          ["north", 0, -1],
          ["south", 0, 1],
          ["east", 1, 0],
          ["west", -1, 0],
        ] as const
      )
        .filter(([, dx, dy]) => open(x, y, dx, dy))
        .map(([facing]) => ({ position: [x, y], facing }));
    });
  for (const { position, facing } of spots) {
    const r = await api.call("restore_save", { path: { save_id: save.id }, body: {} as never });
    const path = { session_id: r.id };
    const at = (
      await sendAsReferee(api, r.id, { command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: "blackspur", level_number: 1, position, facing } } as unknown as AnyCommand)
    ).outcome;
    if (!at.accepted) continue;
    await sendAsReferee(api, r.id, {
      command_type: "spawn_monsters",
      source: null,
      template_id: "goblin",
      count_dice: null,
      count_fixed: 4,
      distance_feet: 20,
      stance: "hostile",
      aware: true,
      party_aware: true,
      stance_fixed: true,
    } as unknown as AnyCommand);
    let v = await api.call("get_player_view", { path });
    if (v.mode === "encounter") v = (await api.call("send_command", { path, body: { command_type: "engage_battle" } as AnyCommand, query: { include: "view" } })).view!;
    const waiting = () => v.party.filter((m) => m.current_hp > 0 && tacticalOf(v)?.waiting.includes(m.id)).length;
    const first = waiting();
    most = Math.max(most, first);
    let late = 0;
    let n = 0;
    for (; tacticalOf(v) && n < 600; n++) {
      const cmd = await quickPartyCommand(api, r.id, v);
      if (!cmd) break;
      const out = await api.call("send_command", { path, body: cmd, query: { include: "view" } });
      if (out.accepted) v = out.view!;
      if (waiting()) late = tacticalOf(v)!.round;
    }
    results.push(`${position} ${facing}: ${first} waiting, the last until round ${late}; ${tacticalOf(v) ? "stuck" : v.mode}`);
    await api.call("delete_session", { path });
  }
  expect(results.length).toBeGreaterThan(15);
  // Round a corner, four have room at first; the rest are in by the fifth round.
  expect(most).toBeLessThanOrEqual(5);
  expect(results.filter((x) => !/until round [0-5]; (exploring|game_over)$/.test(x))).toEqual([]);
}, 240_000);
