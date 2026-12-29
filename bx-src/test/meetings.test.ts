// Meetings in the open (WILDERNESS-PLAN W2): each way one can end, played through the engine with the
// orders the screens give, and what the players are told about it.
import { beforeAll, describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, CommandOutcome, PlayerView } from "../src/engine/api";
import { buildHexvale } from "../src/game/adventures/hexvale-source";
import { summarize } from "../src/game/after-battle";
import { type PlanId, candidates, choices, keyOf, nearestFirst, quickPlan, roundOrders } from "../src/game/long-range";
import { odds } from "../src/game/meeting";
import { importPremade, loadPool } from "../src/game/premades/pool";
import { quickPartyCommand } from "../src/game/tactical";
import { condense } from "../src/game/words";
import { drawTrail } from "../src/hex/draw";
import { FAR, drawField, placeAt } from "../src/hex/field";
import { directionTo } from "../src/hex/geometry";
import { sendAsReferee } from "../src/module/runtime";
import { bootNodeEngine } from "./node-engine";
import { SIX, premadeParty } from "./premade-party";

let api: BxApi;
let adventure_id: string;
let character_ids: string[];
/** The magic-user again, with this spell in the book. */
const mages = new Map<string, string>();

beforeAll(async () => {
  api = (await bootNodeEngine()).player;
  adventure_id = (await api.call("upload_adventure", { body: buildHexvale({ quiet: true }).doc as never, role: "referee" })).id!;
  character_ids = await premadeParty(api, SIX);
  const pool = await loadPool();
  for (const spell of ["magic_missile", "sleep"]) mages.set(spell, await importPremade(api, { ...pool.find((p) => p.name === "Imra")!, spell_book: [spell] }));
}, 60_000);

/** A party a day's step out of Fernhallow, meeting these creatures. */
async function meet(seed: number, template_id: string, count_fixed: number, distance_feet: number, stance: string, more: Record<string, unknown> = {}, magic?: string) {
  const s = await api.call("create_session", {
    body: { adventure_id, character_ids: magic ? [...character_ids.slice(0, 5), mages.get(magic)!] : character_ids, seed, ruleset: { combat_mode: "tactical", encumbrance: "none" } } as never,
    role: "referee",
  });
  const path = { session_id: s.id };
  const g = {
    v: (await api.call("get_player_view", { path })) as PlayerView,
    async send(body: Record<string, unknown>): Promise<CommandOutcome> {
      const o = await api.call("send_command", { path, query: { include: "view" }, body: body as AnyCommand });
      expect(o.accepted, `${String(body.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
      g.v = o.view!;
      return o;
    },
    async preview() {
      return api.call("preview_battle_round", { path, body: { declarations: [], candidates: candidates(g.v) } });
    },
    /** One step of the grid's own Quick. */
    async quick() {
      return g.send((await quickPartyCommand(api, s.id, g.v)) as never);
    },
    /** Fight a round to this plan. */
    async round(plan: PlanId) {
      return g.send({ command_type: "resolve_battle_round", declarations: roundOrders(plan, new Map(), g.v, await g.preview()) });
    },
  };
  await g.send({ command_type: "set_out" });
  await g.send({ command_type: "travel", direction: "northeast" });
  if (magic) {
    const id = g.v.party.find((m) => m.class_id === "magic_user")!.id;
    await g.send({ command_type: "rest", kind: "night" });
    await g.send({ command_type: "prepare_spells", character_id: id, selections: [{ spell_id: magic }] });
  }
  const r = await sendAsReferee(api, s.id, { command_type: "spawn_monsters", source: null, template_id, count_fixed, distance_feet, stance, aware: true, party_aware: true, ...more } as never);
  expect(r.outcome.accepted).toBe(true);
  g.v = await api.call("get_player_view", { path });
  return g;
}

describe("a meeting in the open", () => {
  it("ends in peace with friends, on the same hex", async () => {
    const g = await meet(1, "acolyte", 3, 300, "friendly");
    expect(g.v).toMatchObject({ mode: "encounter", encounter: { stance: "friendly", flight_days: null } });
    const at = g.v.travel!.at;
    await g.send({ command_type: "part_ways" });
    expect(g.v).toMatchObject({ mode: "traveling", travel: { at } });
  });

  it("can be slipped away from: freely when they're unsure, for certain when they haven't noticed", async () => {
    const unsure = await meet(2, "goblin", 4, 360, "uncertain");
    expect(odds(unsure.v.encounter!)).toMatch(/won't follow/);
    await unsure.send({ command_type: "evade", drop: "none" });
    expect(unsure.v.mode).toBe("traveling");
    for (const seed of [1, 2, 3, 4]) {
      const blind = await meet(seed, "normal_wolf", 5, 330, "hostile", { aware: false });
      if (!blind.v.encounter!.monsters_surprised || blind.v.encounter!.party_surprised) continue;
      expect(odds(blind.v.encounter!)).toMatch(/for certain/);
      await blind.send({ command_type: "evade", drop: "none" });
      expect(blind.v.mode).toBe("traveling");
    }
  }, 60_000);

  it("can become a chase, a day and a hex at a time, until they're caught or shake it off", async () => {
    let caught = 0;
    let shaken = 0;
    for (let seed = 1; seed <= 14 && !(caught && shaken); seed++) {
      const g = await meet(seed, "normal_wolf", 6, 400, "hostile");
      for (let day = 1; g.v.mode === "encounter" && !g.v.encounter!.evade_rejections.none!.length; day++) {
        const was = g.v.travel!.at;
        const o = await g.send({ command_type: "evade", drop: "none" });
        const flight = o.events.find((e) => e.event_type === "flight");
        if (!flight) {
          if (day > 1) shaken++;
          break;
        }
        expect(flight).toMatchObject({ day });
        expect(directionTo(was, g.v.travel!.at, 12, 9)).toBe(flight.direction);
        // The day's meals are told in a line or two, not once for each member.
        expect(
          condense(
            o.messages,
            SIX.map((_, i) => `character-000${i + 1}`),
          ).filter((m) => /for the day/.test(m)).length,
        ).toBeLessThanOrEqual(2);
      }
      if (g.v.encounter?.evade_rejections.none?.[0]?.code === "encounter.evade.caught") {
        caught++;
        await g.send({ command_type: "engage_battle" });
        expect(g.v.mode).toBe("tactical"); // they're upon the party: no long range left
      }
    }
    expect(caught).toBeGreaterThan(0);
    expect(shaken).toBeGreaterThan(0);
  }, 90_000);
});

describe("a fight at long range", () => {
  it("offers what the engine allows, and closes to the grid", async () => {
    const g = await meet(5, "orc", 4, 540, "attacks");
    expect(g.v.mode).toBe("battle");
    const p = await g.preview();
    const thrower = g.v.party.find((m) => choices(m, g.v, p).some((c) => c.orders.action === "attack"))!;
    const shot = choices(thrower, g.v, p).find((c) => c.orders.action === "attack")!;
    expect(shot.why?.code).toBe("combat.attack.out_of_range");
    // Nobody's dagger carries that far, but Ilse has a bow in her pack and arrows for it.
    expect(roundOrders("shoot", new Map(), g.v, p).filter((x) => x.action !== "hold")).toMatchObject([{ action: "ready_item", item_id: "short_bow" }]);
    // One member's own orders stand among the party's, but a formation moves as one.
    const lead = g.v.encounter!.declarers[0]!;
    const close = choices(g.v.party[0]!, g.v, p).find((c) => c.label === "Close in")!;
    const own = new Map([[lead, close.key]]);
    expect(keyOf(roundOrders("hold", own, g.v, p)[0]!)).toBe(close.key);
    expect(new Set(roundOrders("withdraw", own, g.v, p).map((x) => x.move))).toEqual(new Set(["fighting_withdrawal"]));
    let shots = 0;
    for (let i = 0; i < 12 && g.v.mode === "battle"; i++) shots += (await g.round("shoot")).events.filter((e) => e.event_type === "attack_rolled").length;
    expect(shots).toBeGreaterThan(0);
    expect(["tactical", "traveling"]).toContain(g.v.mode);
  }, 60_000);

  it("can be won before they arrive, and tells what it came to", async () => {
    let won = 0;
    for (let seed = 1; seed <= 12 && !won; seed++) {
      const g = await meet(seed, "goblin", 1, 480, "attacks");
      let last: number | null = null;
      for (let i = 0; i < 20 && g.v.mode === "battle"; i++) {
        const plan = quickPlan(g.v, await g.preview(), last);
        last = nearestFirst(g.v)[0]!.distance_feet;
        const o = await g.round(plan);
        if (g.v.mode === "traveling") {
          won++;
          expect(summarize(o.events as never)).toMatchObject({ outcome: "victory", foes: [{ slain: 1 }] });
        }
      }
    }
    expect(won).toBe(1);
  }, 90_000);

  it("can be run from, and be won on the grid", async () => {
    const g = await meet(6, "orc", 5, 480, "attacks");
    const o = await g.round("run");
    expect(o.events.some((e) => e.event_type === "battle_ended")).toBe(true);
    expect(["encounter", "traveling"]).toContain(g.v.mode);
    const b = await meet(7, "goblin", 2, 100, "attacks");
    expect(b.v.mode).toBe("tactical");
    let events: CommandOutcome["events"] = [];
    for (let i = 0; i < 300 && b.v.mode === "tactical"; i++) events = (await b.quick()).events;
    expect(b.v.mode).toBe("traveling");
    expect(summarize(events as never)?.outcome).toBe("victory");
  }, 90_000);

  it.each(["magic_missile", "sleep"])(
    "lets a caster cast %s where it carries",
    async (spell) => {
      const g = await meet(3, "orc", 4, 540, "attacks", {}, spell);
      const mage = g.v.party.find((m) => m.memorized_spells.length)!;
      expect(mage).toBeDefined();
      let cast = false;
      for (let i = 0; i < 6 && g.v.mode === "battle" && !cast; i++) {
        const p = await g.preview();
        const spells = choices(mage, g.v, p).filter((c) => c.orders.action === "cast");
        const ok = spells.find((c) => !c.why);
        const o = await g.send({ command_type: "resolve_battle_round", declarations: roundOrders("hold", new Map(ok ? [[mage.id, ok.key]] : []), g.v, p) });
        cast = o.events.some((e) => e.event_type === "spell_cast");
      }
      expect(cast).toBe(true);
    },
    60_000,
  );

  it("goes to them when they won't come", () => {
    const v = { encounter: { declarers: [], groups: [{ id: "g", count: 1, fled: false, distance_feet: 400, members: [] }] }, party: [] } as unknown as PlayerView;
    expect([quickPlan(v, null, null), quickPlan(v, null, 460), quickPlan(v, null, 400)]).toEqual(["hold", "hold", "advance"]);
  });
});

describe("the pictures", () => {
  it("puts nearer things lower, larger and to the left", () => {
    const at = [0, 120, 480, FAR, 2000].map((d) => placeAt(d, 600, 500));
    for (let i = 1; i < 4; i++) {
      expect(at[i]!.x).toBeGreaterThan(at[i - 1]!.x);
      expect(at[i]!.y).toBeLessThan(at[i - 1]!.y);
      expect(at[i]!.size).toBeLessThan(at[i - 1]!.size);
    }
    expect(at[4]).toEqual(at[3]);
  });
  it("draws every kind of country by day and night, and a chase's trail", () => {
    for (const t of ["clear", "grassland", "settled", "city", "forest", "hills", "barren", "desert", "jungle", "swamp", "mountains"] as const)
      for (const hour of [0, 12]) expect(drawField(t, hour, 500, 400)).not.toMatch(/NaN|undefined/);
    const trail = drawTrail({ path: ["0505", "0604", "0603"], foe: "normal_wolf", caught: false });
    expect(trail.match(/hx-dayno/g)).toHaveLength(2);
    expect(trail).not.toMatch(/NaN|undefined/);
    expect(drawTrail({ path: ["0505"], foe: null, caught: false })).toBe("");
  });
  it("leaves out healing that healed nothing", () => {
    expect(condense(["Pip regains 0 hit points (magical).", "Pip regains 10 hit points (magical)."], [])).toEqual(["Pip regains 10 hit points (magical)."]);
  });
  it("tells a day's meals once", () => {
    const say = (id: number, what: string) => `character-000${id} ${what}.`;
    const all = ["character-0001", "character-0002"];
    expect(condense(["Dusk falls.", say(1, "has no food for the day"), say(1, "has no water for the day"), say(2, "has no food for the day")], all)).toEqual([
      "Dusk falls.",
      "Nobody has food for the day.",
      say(1, "has no water for the day"),
    ]);
    expect(condense([say(1, "consumes the day's food"), say(2, "consumes the day's food")], all)).toEqual(["The party eats its day's food."]);
    expect(condense([say(1, "has no food for the day"), say(2, "has no food for the day")], [...all, "character-0003"])).toEqual(["character-0001 and character-0002 have no food for the day."]);
  });
});
