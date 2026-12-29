// What the balance tests of "The Road to Mount Cinder" share: a premade party on a hex of one of its lands,
// meeting a row of that land's own table, fighting it on Quick or getting away.
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { WanderingTable } from "../src/engine/bxapi";
import { payloadOf } from "../src/editor/model";
import { terrainAt } from "../src/editor/world-model";
import { LANDS, type ZoneId } from "../src/game/adventures/cinder/map";
import type { buildCinder } from "../src/game/adventures/cinder/source";
import { importPremade, premadeAt } from "../src/game/premades/pool";
import { quickPartyCommand } from "../src/game/tactical";
import { candidates, nearestFirst, quickPlan, roundOrders } from "../src/game/long-range";
import { sendAsReferee } from "../src/module/runtime";
import { foeKind, theirShip } from "../src/module/sea";
import { compileSetPiece, setBattlefieldCommand } from "../src/module/setpiece";
import { shipDeck } from "../src/module/ship-deck";
import { SIX } from "./premade-party";

type Row = WanderingTable["rows"][number];

/** Where meetings are fought on a small ship's deck, with the party in port as the engine sees it. */
export const AT_SEA: ReadonlySet<ZoneId> = new Set(["gulf", "deep"] as const);

/** Six premades of a level, on their feet in the open in one of the world's lands, saved once for each seed. */
export class Ground {
  private parties = new Map<number, string[]>();
  private saves = new Map<string, string>();
  constructor(
    private api: BxApi,
    private adventure_id: string,
    private doc: ReturnType<typeof buildCinder>["doc"],
  ) {}

  private async start(zone: ZoneId, level: number, seed: number): Promise<string> {
    const key = `${zone} ${level} ${seed}`;
    const had = this.saves.get(key);
    if (had) return had;
    let character_ids = this.parties.get(level);
    if (!character_ids) {
      character_ids = [];
      for (const name of SIX) character_ids.push(await importPremade(this.api, (await premadeAt(name, level))!));
      this.parties.set(level, character_ids);
    }
    const s = await this.api.call("create_session", {
      body: { adventure_id: this.adventure_id, character_ids, seed, ruleset: { combat_mode: "tactical", tactical_side_turns: "combatants", encumbrance: "none" } } as never,
      role: "referee",
    });
    const { region } = payloadOf(this.doc).setting!;
    // A bare hex of the land's own country: no town, no named place, no way into anything.
    const busy = new Set([...region.places.map((x) => x.at), ...payloadOf(this.doc).setting!.towns.map((t) => t.at), ...Object.values(payloadOf(this.doc).placement!.dungeons).map((d) => d!.at)]);
    const bare = region.zones.find((z) => z.id === zone)!.hexes.filter((at) => !busy.has(at) && terrainAt(region, at) !== "water");
    const hex = AT_SEA.has(zone) ? payloadOf(this.doc).setting!.towns.find((t) => t.id === "gullhaven")!.at : bare[(seed * 7) % bare.length]!;
    await sendAsReferee(this.api, s.id, { command_type: "place_party", source: null, location: { kind: "wilderness" }, hex } as never);
    const save = await this.api.call("save_session", { path: { session_id: s.id }, body: { label: key } });
    this.saves.set(key, save.id);
    await this.api.call("delete_session", { path: { session_id: s.id } });
    return save.id;
  }

  private async meet(zone: ZoneId, row: Row, level: number, seed: number, how: Record<string, unknown>) {
    const game = await this.api.call("restore_save", { path: { save_id: await this.start(zone, level, seed) }, body: {} });
    const path = { session_id: game.id };
    const entry = row.entry as { monster_ids: string[] };
    const { outcome } = await sendAsReferee(this.api, game.id, {
      command_type: "spawn_monsters",
      source: null,
      template_id: entry.monster_ids[0],
      ...(row.count_dice ? { count_dice: row.count_dice } : { count_fixed: row.count_fixed }),
      ...how,
    } as never);
    if (!outcome.accepted) throw new Error(`${row.name}: ${JSON.stringify(outcome.rejections)}`);
    const g = {
      id: game.id,
      v: (await this.api.call("get_player_view", { path })) as PlayerView,
      send: async (body: unknown) => {
        const o = await this.api.call("send_command", { path, query: { include: "view" }, body: body as AnyCommand });
        if (!o.accepted) throw new Error(`${row.name}: ${JSON.stringify(o.rejections)}`);
        g.v = o.view!;
        return o;
      },
      quick: async () => {
        let last: number | null = null;
        for (let n = 0; n < 900 && (g.v.mode === "tactical" || g.v.mode === "battle"); n++) {
          if (g.v.mode === "tactical") {
            const c = await quickPartyCommand(this.api, game.id, g.v);
            if (!c) break;
            await g.send(c);
          } else {
            const preview = await this.api.call("preview_battle_round", { path, body: { declarations: [], candidates: candidates(g.v) } });
            const plan = quickPlan(g.v, preview, last);
            last = nearestFirst(g.v)[0]!.distance_feet;
            await g.send({ command_type: "resolve_battle_round", declarations: roundOrders(plan, new Map(), g.v, preview) });
          }
        }
      },
      done: () => this.api.call("delete_session", { path }),
    };
    return g;
  }

  /** Lay out the decks: the party's small ship, and the ship they came in if they came in one. */
  private async board(g: { id: string }, row: Row, seed: number) {
    const id = (row.entry as { monster_ids: string[] }).monster_ids[0]!;
    const t = (await this.api.call("get_monster", { path: { monster_id: id } })) as unknown as { categories: string[] };
    const kind = foeKind(id, t.categories);
    const piece = compileSetPiece(shipDeck("small", kind, kind === "ship" ? theirShip(id) : null, `${row.name}${seed}`));
    const { outcome } = await sendAsReferee(this.api, g.id, setBattlefieldCommand(piece));
    if (!outcome.accepted) throw new Error(`${row.name}'s deck: ${JSON.stringify(outcome.rejections)}`);
  }

  /** They attack from this far off, and nobody runs. The members left standing, or 0 for a lost fight. */
  async fight(zone: ZoneId, row: Row, level: number, seed: number, distance_feet = 120): Promise<number> {
    const g = await this.meet(zone, row, level, seed, { distance_feet, stance: "attacks", aware: true, party_aware: true });
    if (AT_SEA.has(zone)) await this.board(g, row, seed);
    await g.quick();
    const left = g.v.mode === "traveling" || g.v.mode === "encounter" ? g.v.party.filter((m) => m.current_hp > 0).length : 0;
    await g.done();
    return left;
  }

  /**
   * They meet as strangers do in the open, 40 to 240 yards apart, and the party wants no part of it. True when
   * it gets away with nobody lost: they let it go, or lose the trail, however many days that takes.
   */
  async escape(zone: ZoneId, row: Row, level: number, seed: number): Promise<boolean> {
    const dice = [3, 5, 7, 11].reduce((n, k) => n + 1 + ((seed * k + k) % 6), 0);
    const g = await this.meet(zone, row, level, seed, { distance_feet: dice * 30, party_aware: true });
    for (let i = 0; i < 20 && g.v.mode === "encounter"; i++) {
      const e = g.v.encounter!;
      if (e.stance === "friendly") await g.send({ command_type: "part_ways" });
      else if (e.evade_rejections.none?.length) break;
      else await g.send({ command_type: "evade", drop: "none" });
    }
    if (g.v.mode === "battle") {
      // They came at once: turn and run while there's ground between them.
      for (let i = 0; i < 6 && g.v.mode === "battle"; i++) {
        const preview = await this.api.call("preview_battle_round", { path: { session_id: g.id }, body: { declarations: [], candidates: candidates(g.v) } });
        await g.send({ command_type: "resolve_battle_round", declarations: roundOrders("run", new Map(), g.v, preview) });
      }
      for (let i = 0; i < 20 && g.v.mode === "encounter" && !g.v.encounter!.evade_rejections.none?.length; i++) await g.send({ command_type: "evade", drop: "none" });
    }
    const away = g.v.mode === "traveling" && g.v.party.every((m) => m.current_hp > 0);
    await g.done();
    return away;
  }
}

export const landOf = (id: ZoneId) => LANDS.find((z) => z.id === id)!;
