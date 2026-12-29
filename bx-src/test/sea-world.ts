// A sea to sail on for tests (WILDERNESS-PLAN W8): the Vale of Fernhallow with open water to its east, and an
// island beyond it with a second port and a cave that only a ship can reach. The dice of the sea are the
// test's to choose; the engine's own are its session's.
import { expect } from "vitest";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { AdventureDocument, HexDirection, Setting, ZoneSpec } from "../src/engine/bxapi";
import { wandering } from "../src/game/adventures/dungeon-kit";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { directionTo, hexAt } from "../src/hex/geometry";
import { type EventUI, EventRuntime, type Page, rollDice, sendAsReferee } from "../src/module/runtime";
import type { Sidecar } from "../src/module/sidecar";
import { SeaWorld, playable } from "../src/module/seaworld";
import { Voyage } from "../src/module/voyage";
import { SIX, premadeParty } from "./premade-party";

/** Eighteen columns more: open sea, then an island three hexes across. */
const EAST = [
  "~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~ggg~~~",
  "~~~~~~~~~~~~ghg~~~",
  "~~~~~~~~~~~~ggg~~~",
  "~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~",
];

export function buildSeaworld(): { doc: AdventureDocument; bx: Sidecar } {
  const { doc, bx } = buildHexvale({ quiet: true });
  const p = doc.payload;
  const setting = p.setting!;
  setting.region.rows = setting.region.rows.map((r, i) => r + EAST[i]!) as typeof setting.region.rows;
  const isle: string[] = [];
  const sea: string[] = [];
  EAST.forEach((r, y) => [...r].forEach((c, x) => (c === "~" ? sea : isle).push(hexAt(x + 13, y + 1))));
  const at = (list: string[]) => list as unknown as ZoneSpec["hexes"];
  setting.region.zones.push({
    id: "isle",
    hexes: at(isle),
    chance_in_six: 6,
    table: wandering(
      "isle",
      "The isle",
      Array.from({ length: 6 }, () => ["Wolves", "normal_wolf", "1d2"] as [string, string, string]),
    )!.table,
  });
  const salt = setting.towns.find((t) => t.id === "saltmere")!;
  setting.towns.push({ ...structuredClone(salt), id: "farhaven", at: "2505" } as Setting["towns"][number]);
  (setting.towns.at(-1)!.town as { name: string }).name = "Farhaven";
  p.placement!.dungeons["eel-hole"] = { at: "2706" as never, charted: false, shown_when: null };
  bx.settlements = { saltmere: { port: { sale: ["boat", "small"], charter: ["boat", "small"] } }, farhaven: { port: { charter: ["small"] } } };
  bx.events!.push({ id: "bottle", name: "A bottle", trigger: { on: "hex", at: "1808" }, steps: [{ do: "text", text: "A bottle bobs by." }] } as never);
  return { doc, bx };
}

/** The party's game with its sea. `dice` answers the sea's rolls in turn: a missing one is 3, or 7 for the wind. */
export async function putOut(api: BxApi, opts: { seed?: number; gold?: number; from?: string; world?: { doc: AdventureDocument; bx: Sidecar }; characters?: string[]; save?: string } = {}) {
  const { doc, bx } = opts.world ?? buildSeaworld();
  const [WIDE, TALL] = [doc.payload.setting!.region.rows[0]!.length, doc.payload.setting!.region.rows.length];
  const info = opts.save ? null : await api.call("upload_adventure", { body: playable(doc, bx) as never, role: "referee" });
  const s = !info
    ? await api.call("restore_save", { path: { save_id: opts.save! }, body: {} })
    : await api.call("create_session", {
        body: { adventure_id: info.id!, character_ids: opts.characters ?? (await premadeParty(api, SIX)), seed: opts.seed ?? 5, ruleset: { combat_mode: "tactical", encumbrance: "none" } } as never,
        role: "referee",
      });
  const path = { session_id: s.id };
  const game = { v: (await api.call("get_player_view", { path })) as PlayerView, pages: [] as Page[], said: [] as string[], dice: [] as [string, number][], rolled: [] as string[] };
  const refresh = async () => void (game.v = await api.call("get_player_view", { path }));
  const referee = async (cmd: AnyCommand) => {
    const { outcome } = await sendAsReferee(api, s.id, cmd);
    await refresh();
    return outcome;
  };
  const send = async (body: AnyCommand) => {
    const o = await api.call("send_command", { path, query: { include: "view" }, body });
    if (o.view) game.v = o.view;
    return o;
  };
  const host = { api, sessionId: () => s.id, view: () => game.v, referee, send, say: (t: string) => void game.said.push(t) };
  const roll = async (d: string) => {
    game.rolled.push(d);
    // Every roll goes through the engine, script or no script, so one it hasn't the dice for fails here.
    const real = await rollDice(api, s.id, d);
    expect(real).toBeGreaterThanOrEqual(1);
    const i = game.dice.findIndex(([x]) => x === d);
    return i >= 0 ? game.dice.splice(i, 1)[0]![1] : d === "2d6" ? 7 : d === "1d6" ? 6 : 3;
  };
  const world = new SeaWorld(doc, bx);
  const sail = () => new Voyage(host, world, roll);
  const voyage = sail();
  const ui: EventUI = { page: async (p) => (game.pages.push(p), 0), input: async () => "", pickMember: async (_p, m) => m[0]!.id };
  const events = new EventRuntime({ ...host, seaHex: () => (voyage.aboard ? voyage.state.at : null) }, bx, ui);
  if (opts.save) await voyage.load();
  await events.opened();
  if (opts.gold) await referee({ command_type: "grant_coins", character_id: game.v.party[0]!.id, coins: { gp: opts.gold } } as AnyCommand);
  if (!opts.save) await referee({ command_type: "place_party", location: { kind: "town", town_id: opts.from ?? "saltmere" } } as AnyCommand);
  const ok = async (body: Record<string, unknown>) => {
    const o = await send(body as AnyCommand);
    expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
    return o;
  };
  /** Sail along the shortest way to where `there` is, anchoring at night. */
  const course = async (there: string, most = 60) => {
    for (let i = 0; i < most; i++) {
      const way = voyage.courseTo(there);
      if (voyage.state.reckoned === there) return;
      if (!way) {
        expect(voyage.landings(), `no way to ${there}`).toContain(there);
        return;
      }
      const stuck = voyage.stuck();
      if (stuck && !voyage.state.meeting) await voyage.anchor("night");
      else await voyage.sail(directionTo(voyage.state.reckoned, way[0]!, WIDE, TALL) as HexDirection);
      await events.afterChange();
      if (voyage.state.meeting || !voyage.aboard) return;
    }
    throw new Error(`Never reached ${there}: ${JSON.stringify(voyage.state)} ${game.said.slice(-5).join(" | ")}`);
  };
  return { api, game, voyage, sail, world, events, referee, send, ok, refresh, course, path, doc, bx };
}
