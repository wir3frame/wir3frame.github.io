// Battlefields in the open (WILDERNESS-PLAN W3): fields made for each kind of country, fields drawn by
// hand, which of them a meeting gets, and a fight on every one.
import { beforeAll, describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { drawnField, gapOf, placeOf, SetPieces } from "../src/game/setpieces";
import { candidates, roundOrders } from "../src/game/long-range";
import type { Game } from "../src/game/store";
import { quickPartyCommand, tacticalOf } from "../src/game/tactical";
import { FLAT_BLOCKED, groundOf, OUTDOOR_FLOOR, OUTDOOR_STANDING, outdoorFloor, outdoorStanding } from "../src/iso/outdoors";
import { battleground, MAX_GAP, PLACES } from "../src/module/battleground";
import { compileSetPiece, OUTDOOR_LEGEND, SET_PIECE_LEGEND, type SetPiece, setPieceProblems } from "../src/module/setpiece";
import { sendAsReferee } from "../src/module/runtime";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";
import { SIX, premadeParty } from "./premade-party";

const SEEDS = 150;
const bare = (sp: SetPiece) => sp.rows.map((r) => r.replace(/[@M]/g, "."));

/** Every open square that can be walked to from the party's anchor. */
function reach(sp: SetPiece): { open: number; walked: Set<string>; near: number } {
  const open = (x: number, y: number) => {
    const c = sp.rows[y]?.[x];
    return c !== undefined && !SET_PIECE_LEGEND[c]!.blocked;
  };
  const { party_anchor: from, monster_anchor: foe } = compileSetPiece(sp);
  const walked = new Set([String(from)]);
  const queue: [number, number][] = [[from[0], from[1]]];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const k = `${x + dx},${y + dy}`;
      if (walked.has(k) || !open(x + dx, y + dy)) continue;
      walked.add(k);
      queue.push([x + dx, y + dy]);
    }
  }
  const all = sp.rows.flatMap((r, y) => [...r].map((_, x) => [x, y] as const)).filter(([x, y]) => open(x, y));
  const far = (s: readonly number[], t: readonly number[]) => Math.max(Math.abs(s[0]! - t[0]!), Math.abs(s[1]! - t[1]!));
  return { open: all.length, walked, near: all.filter((s) => far(s, foe) < far(s, from)).length };
}

describe("a field made for the country", () => {
  it.each(PLACES)("is sound for $name, whatever the seed", ({ place }) => {
    for (let i = 0; i < SEEDS; i++) {
      const sp = battleground(place, `seed-${i}`, 24);
      expect(setPieceProblems(sp)).toEqual([]);
      const c = compileSetPiece(sp);
      expect(JSON.stringify(c.battlefield).length).toBeLessThan(65_536);
      const { open, walked, near } = reach(sp);
      // A way from one side to the other, nobody shut in, a way out at each end, and room for a crowd.
      expect(walked.has(String(c.monster_anchor))).toBe(true);
      expect(walked.size).toBe(open);
      expect(c.battlefield.exits.filter((e) => e.startsWith("0,")).length).toBeGreaterThan(0);
      expect(c.battlefield.exits.filter((e) => e.startsWith("37,")).length).toBeGreaterThan(0);
      expect(near).toBeGreaterThan(60);
      // Three abreast behind the party's anchor, three deep.
      const back = Math.sign(c.party_anchor[0] - c.monster_anchor[0]);
      for (let d = 0; d < 3; d++) for (const s of [-1, 0, 1]) expect(walked.has(`${c.party_anchor[0] + back * d},${c.party_anchor[1] + s}`), `seed ${i}`).toBe(true);
    }
  });

  it("keeps its scenery whatever the distance, and sets the sides that far apart", () => {
    for (const { place } of PLACES) {
      const [far, near] = [battleground(place, "same", 24), battleground(place, "same", 3)];
      const diff = bare(far).flatMap((r, y) => [...r].filter((c, x) => c !== bare(near)[y]![x]));
      // Only what the marks stand on differs.
      expect(diff.length).toBeLessThanOrEqual(2);
      for (const gap of [1, 3, 12, 24, 99]) {
        const c = compileSetPiece(battleground(place, "same", gap));
        expect(Math.abs(c.party_anchor[0] - c.monster_anchor[0])).toBe(Math.min(gap, MAX_GAP));
      }
      expect(battleground(place, "same", 9)).toEqual(battleground(place, "same", 9));
    }
  });

  it("has a picture for everything in it, on every ground, by day and night", () => {
    for (const d of Object.values(OUTDOOR_LEGEND)) expect(d.blocked ? OUTDOOR_STANDING.has(d.prop!) || FLAT_BLOCKED.has(d.prop!) : OUTDOOR_FLOOR.has(d.prop!), d.name).toBe(true);
    for (const { place } of PLACES)
      for (const day of [true, false]) {
        const ws = groundOf(place.terrain, day);
        for (const k of OUTDOOR_STANDING) expect(outdoorStanding(k, [3, 4], 3, 4, ws, 1, () => false)).toMatch(/^<g class="iso-prop .+<\/g>$/);
        for (const k of OUTDOOR_FLOOR) expect(outdoorFloor(k, [3, 4], 3, 4, ws, 1, () => false, 1)).not.toMatch(/NaN|undefined/);
        for (const k of OUTDOOR_STANDING) expect(outdoorStanding(k, [3, 4], 3, 4, ws, 1, () => false)).not.toMatch(/NaN|undefined/);
      }
  });
});

describe("a drawn field in a module", () => {
  const { doc, bx } = buildHexvale();
  it("is checked: its key, its ground, its squares", () => {
    const check = (fields: Record<string, SetPiece>) =>
      validateSidecar({ ...bx, events: [], world: { battlefields: fields } } as Sidecar, doc)
        .map((p) => p.message)
        .join(" ");
    const good: SetPiece = { ground: "forest", rows: ["t@..M"] };
    expect(check({ "place:Mill Bridge": good, "hex:0706": good, "site:eel-hole": good, "town:saltmere": good, "event:x": good })).toBe("");
    expect(check({ "place:Nowhere": good })).toMatch(/No place/);
    expect(check({ "hex:9999": good })).not.toBe("");
    expect(check({ somewhere: good })).toMatch(/keyed/);
    expect(check({ "event:x": { rows: ["@..M"] } })).toMatch(/names its ground/);
    expect(setPieceProblems({ rows: ["t@.M"] })[0]).toMatch(/Only for a field in the open/);
    expect(validateSidecar(bx, doc)).toEqual([]);
  });
});

let api: BxApi;
let adventure_id: string;
let character_ids: string[];
const { doc, bx } = buildHexvale({ quiet: true });

beforeAll(async () => {
  api = (await bootNodeEngine()).player;
  adventure_id = (await api.call("upload_adventure", { body: doc as never, role: "referee" })).id!;
  character_ids = await premadeParty(api, SIX);
}, 60_000);

/** A party that marched these ways from Fernhallow, with the game's own field-layer beside it. */
async function party(seed: number, ways: string[] = ["northeast"], sidecar: Sidecar = bx) {
  const s = await api.call("create_session", {
    body: { adventure_id, character_ids, seed, ruleset: { combat_mode: "tactical", encumbrance: "none", tactical_side_turns: "combatants" } } as never,
    role: "referee",
  });
  const path = { session_id: s.id };
  const sent: { command_type: string; battlefield: { blocked: unknown[] } }[] = [];
  const g = {
    api,
    session: s,
    view: (await api.call("get_player_view", { path })) as PlayerView,
    async referee(cmd: AnyCommand) {
      if (cmd.command_type === "set_battlefield") sent.push(cmd as never);
      const { outcome } = await sendAsReferee(api, s.id, cmd);
      g.view = await api.call("get_player_view", { path });
      return outcome;
    },
    async send(body: Record<string, unknown>) {
      const o = await api.call("send_command", { path, query: { include: "view" }, body: body as AnyCommand });
      expect(o.accepted, `${String(body.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
      g.view = o.view!;
      return o;
    },
    async spawn(template_id: string, count_fixed: number, distance_feet: number, stance = "attacks") {
      const o = await g.referee({ command_type: "spawn_monsters", source: null, template_id, count_fixed, distance_feet, stance, aware: true, party_aware: true } as never);
      expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
      await pieces.update();
    },
  };
  const pieces = new SetPieces(g as unknown as Game, () => sidecar);
  await g.send({ command_type: "set_out" });
  for (const direction of ways) await g.send({ command_type: "travel", direction });
  return { g, pieces, sent };
}

/** On to the grid, and Quick to the end. Returns how many turns it took. */
async function fightOut(p: Awaited<ReturnType<typeof party>>): Promise<number> {
  const { g, pieces } = p;
  if (g.view.mode === "encounter") await g.send({ command_type: "engage" });
  await pieces.update();
  let n = 0;
  for (; n < 1500 && g.view.mode === "tactical"; n++) await g.send((await quickPartyCommand(api, g.session.id, g.view)) as never);
  return n;
}

describe("a meeting's field", () => {
  it.each(PLACES)(
    "is fought on to the end with Quick: $name",
    async ({ id }) => {
      const p = await party(7);
      p.pieces.call(id);
      await p.g.spawn("goblin", 3, 90);
      const want = compileSetPiece(bx.world!.battlefields![`event:${id}`]!).battlefield.blocked;
      expect(p.sent.at(-1)!.battlefield.blocked).toEqual(want);
      if (p.g.view.mode === "encounter") await p.g.send({ command_type: "engage" });
      expect(p.g.view.mode).toBe("tactical");
      const t = tacticalOf(p.g.view)!;
      expect(t.blocked).toHaveLength(want.length);
      expect(t.combatants).toHaveLength(9);
      // Opened again mid-battle, before the module has been read: it waits, then finds the drawing.
      let read = false;
      const again = new SetPieces(
        p.g as unknown as Game,
        () => (read ? bx : null),
        () => read,
      );
      await again.update();
      expect(again.active).toBeNull();
      read = true;
      await again.update();
      expect(again.active).toMatchObject({ ground: bx.world!.battlefields![`event:${id}`]!.ground, piece: { props: compileSetPiece(bx.world!.battlefields![`event:${id}`]!).props } });
      const turns = await fightOut(p);
      expect(turns).toBeGreaterThan(0);
      expect(p.g.view.mode).not.toBe("tactical");
    },
    120_000,
  );

  it("comes from the country on the map, at the distance they're at, with room for a large band", async () => {
    const p = await party(3);
    const place = placeOf(p.g.view, bx.world);
    expect(place.terrain).toBe(p.g.view.travel!.chart.hexes.find((h) => h.at === p.g.view.travel!.at)!.terrain);
    await p.g.spawn("kobold", 40, 100);
    // In close country osrlib brings them nearer than was asked for.
    const gap = gapOf(p.g.view);
    expect(gap).toBe(Math.ceil(p.g.view.encounter!.groups[0]!.distance_feet! / 5));
    const group = p.g.view.encounter!.groups[0]!.id;
    const want = compileSetPiece(battleground(place, `${p.g.session.id}|${p.g.view.travel!.at}|${group}`, gap));
    expect(p.sent.at(-1)!.battlefield.blocked).toEqual(want.battlefield.blocked);
    if (p.g.view.mode === "encounter") await p.g.send({ command_type: "engage" });
    expect(tacticalOf(p.g.view)!.combatants).toHaveLength(46);
    // A game opened now finds the same ground again.
    await p.pieces.update();
    const props = p.pieces.active!.piece.props;
    const again = new SetPieces(p.g as unknown as Game, () => bx);
    const before = p.sent.length;
    await again.update();
    expect(again.active!.piece.props).toEqual(props);
    expect(p.sent).toHaveLength(before);
  }, 60_000);

  it("is laid out afresh on each new hex of a chase", async () => {
    for (let seed = 1; seed < 12; seed++) {
      const p = await party(seed);
      await p.g.spawn("normal_wolf", 6, 400, "hostile");
      if (p.g.view.mode !== "encounter" || p.g.view.encounter!.evade_rejections.none?.length) continue;
      const was = p.g.view.travel!.at;
      await p.g.send({ command_type: "evade", drop: "none" });
      if (p.g.view.mode !== "encounter" || p.g.view.travel!.at === was) continue;
      const n = p.sent.length;
      await p.pieces.update();
      expect(p.sent).toHaveLength(n + 1);
      expect(p.pieces.active!.ref).toContain(`|${p.g.view.travel!.at}|`);
      return;
    }
    throw new Error("No chase in a dozen tries.");
  }, 60_000);
});

describe("a fight that closes from long range", () => {
  it.each(["hold", "advance"] as const)(
    "starts on the grid as far apart as it had come: %s",
    async (plan) => {
      for (let seed = 1; seed < 5; seed++) {
        const p = await party(seed);
        await p.g.spawn("goblin", 4, 420);
        if (p.g.view.mode === "encounter") await p.g.send({ command_type: "engage" });
        await p.pieces.update();
        for (let i = 0; i < 12 && p.g.view.mode === "battle"; i++) {
          const preview = await api.call("preview_battle_round", { path: { session_id: p.g.session.id }, body: { declarations: [], candidates: candidates(p.g.view) } });
          await p.g.send({ command_type: "resolve_battle_round", declarations: roundOrders(plan, new Map(), p.g.view, preview) });
          await p.pieces.update();
        }
        expect(p.g.view.mode).toBe("tactical");
        expect(tacticalOf(p.g.view)!.blocked).toEqual(p.sent.at(-1)!.battlefield.blocked);
        expect(Math.abs(sides(p.g.view) - gapOf(p.g.view))).toBeLessThanOrEqual(2);
      }
    },
    60_000,
  );
});

/** The squares between the two front ranks. */
function sides(v: PlayerView): number {
  const t = tacticalOf(v)!;
  const [us, them] = [t.combatants.filter((c) => c.side === "party"), t.combatants.filter((c) => c.side !== "party")];
  return Math.min(...us.flatMap((a) => them.map((b) => Math.max(Math.abs(a.square![0] - b.square![0]), Math.abs(a.square![1] - b.square![1])))));
}

describe("which field a place gets", () => {
  const f = (n: number): SetPiece => ({ ground: "clear", rows: [`@${".".repeat(n)}M`] });
  const hex = (at: string, more: object = {}) => ({ at, terrain: "forest", routes: [], shore: [], name: "", town_id: "", ...more });
  const view = (at: string, hexes: object[], sites: object[] = []) => ({ travel: { at, chart: { hexes, sites } } }) as unknown as PlayerView;
  const world = { battlefields: { "place:Mill": f(1), "site:tor": f(2), "town:fern": f(3), "hex:0101": f(4), "event:bandits": f(5) }, places: { Mill: "bridge", Ring: "stones" } } as never;

  it("puts an event's field first, then the place's, the site's, the town's and the hex's", () => {
    const mill = view("0101", [hex("0101", { name: "Mill" })]);
    expect(drawnField(mill, world, false, "bandits")).toEqual(f(5));
    expect(drawnField(mill, world, false)).toEqual(f(1));
    expect(drawnField(view("0202", [hex("0202")], [{ at: "0202", dungeon_id: "tor" }]), world, false)).toEqual(f(2));
    expect(drawnField(view("0202", [hex("0202", { town_id: "fern" })]), world, false)).toEqual(f(3));
    expect(drawnField(view("0101", [hex("0101")]), world, false)).toEqual(f(4));
    expect(drawnField(view("0303", [hex("0303")]), world, false)).toBeNull();
  });

  it("never tells a lost party where it is", () => {
    // The hex they believe in is the only one asked about, and its own field would say they're there.
    expect(drawnField(view("0101", [hex("0101")]), world, true)).toBeNull();
    expect(placeOf(view("0909", [hex("0101")]), world)).toEqual({ terrain: "clear" });
  });

  it("reads the ground from roads, rivers, shores and marks", () => {
    const at = (more: object) => placeOf(view("0101", [hex("0101", more)]), world);
    expect(at({ routes: [{ kind: "road" }, { kind: "river" }] })).toMatchObject({ terrain: "forest", way: "road", river: true });
    expect(at({ name: "Mill", routes: [{ kind: "river" }] })).toMatchObject({ bridge: true });
    expect(at({ name: "Ring" })).toMatchObject({ feature: "stones" });
    expect(at({ shore: ["north"] })).toMatchObject({ shore: true });
    expect(at({ town_id: "fern" })).toMatchObject({ terrain: "settled" });
    expect(at({ terrain: "water" })).toMatchObject({ terrain: "clear" });
  });
});
