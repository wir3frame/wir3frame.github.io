// Items on the battlefield, emulated (src/game/floor-items.ts, TACTICAL-PLAN.md T6 path B). In the
// Proving Grounds' fire hall: a member throws a dagger at a goblin and it lands on the goblin's
// square; another drops their pack's heaviest thing and it's picked up again; after the victory,
// what's still on the floor is gathered back into the party's packs. With it off, nothing changes.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, CommandOutcome, PlayerView } from "../src/engine/api";
import { sendAsReferee } from "../src/module/runtime";
import { buildProving } from "../src/game/adventures/proving-source";
import { FloorItems, droppable, setFloorItemsOn } from "../src/game/floor-items";
import type { Change, Game } from "../src/game/store";
import { quickPartyCommand, tacticalOf, turnPreview } from "../src/game/tactical";
import { provingParty, startTrial } from "./proving";
import { bootNodeEngine } from "./node-engine";

// The browser's storage, for the ledger and the switch.
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
});
afterEach(() => store.clear());

/** Just enough of the game's store: its view, and commands that report each change to the floor items. */
function shim(api: BxApi, sid: string, view: PlayerView) {
  const said: string[] = [];
  let floor: FloorItems | null = null;
  const game = {
    api,
    view,
    session: { id: sid },
    names: new Map<string, string>(),
    say: (t: string) => void said.push(t),
    async send(cmd: AnyCommand) {
      const viewBefore = game.view;
      const o = await api.call("send_command", { path: { session_id: sid }, body: cmd, query: { include: "view" } });
      if (o.accepted) game.view = o.view!;
      await floor?.afterChange({ before: null, cmd, outcome: o, viewBefore } as Change);
      return o;
    },
    async referee(cmd: AnyCommand) {
      const viewBefore = game.view;
      const { outcome } = await sendAsReferee(api, sid, cmd);
      game.view = await api.call("get_player_view", { path: { session_id: sid } });
      await floor?.afterChange({ before: null, cmd, outcome: { ...outcome, view: game.view } as CommandOutcome, viewBefore } as Change);
      return outcome;
    },
  };
  floor = new FloorItems(game as unknown as Game);
  return { game, floor, said };
}

const packOf = (v: PlayerView, id: string) => JSON.stringify(v.party.find((m) => m.id === id)!.inventory);
const daggers = (v: PlayerView, id: string) => (packOf(v, id).match(/"id": ?"dagger"/g) ?? []).length;

describe("items on the battlefield (emulated)", () => {
  it("throws, drops, picks up and gathers after the fight", async () => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: buildProving().doc as unknown as Record<string, unknown>, role: "referee" });
    const trial = await startTrial(api, info.id!, await provingParty(api));
    await trial.ref({ command_type: "grant_item", character_id: trial.ids[0], item_id: "dagger", quantity: 1, spell_ids: [] });
    await trial.send({ command_type: "equip_item", character_id: trial.ids[0], item_id: "dagger" });
    await trial.ref({ command_type: "grant_item", character_id: trial.ids[1], item_id: "iron_spikes", quantity: 1, spell_ids: [] });
    const { game, floor, said } = shim(api, trial.sid, await trial.enter("fire-hall"));
    setFloorItemsOn(true);
    const t = () => tacticalOf(game.view)!;
    const open = async () => {
      if (!t().round_open) await game.send({ command_type: "declare_tactical_round", declarations: [] } as AnyCommand);
      expect(t().round_open).toBe(true);
    };
    const [thrower, dropper] = trial.ids;
    await open();

    // The dagger, thrown at a goblin out of reach: it leaves the pack and lands on the goblin's square.
    expect(t().acting).toContain(thrower);
    const p = await turnPreview(api, trial.sid, thrower!);
    const throw_ = p.attacks.find((a) => a.weapon_id === "dagger" && a.kind === "missile" && !a.ammunition_id)!;
    expect(throw_, JSON.stringify({ p, t: t() }).slice(0, 3000)).toBeTruthy();
    const goblin = t().combatants.find((c) => c.id === throw_.target_id)!.square;
    const before = daggers(game.view, thrower!);
    const thrown = await game.send({
      command_type: "take_tactical_action",
      action: { character_id: thrower, action: "attack", targets: [throw_.target_id], weapon_id: "dagger", ammunition_id: null },
    } as AnyCommand);
    expect(thrown.accepted, JSON.stringify(thrown.rejections)).toBe(true);
    expect(daggers(game.view, thrower!)).toBe(before - 1);
    expect(floor.items).toEqual([{ square: [goblin[0], goblin[1]], item_id: "dagger", quantity: 1, name: "dagger" }]);

    // Iron spikes, dropped where the member stands: the turn is spent, and they're on the floor.
    if (!t().acting.includes(dropper!)) await open();
    const spikes = droppable(
      game.view.party.find((m) => m.id === dropper)!,
      game.view,
    ).find((c) => c.ref === "iron_spikes")!;
    expect(spikes).toBeTruthy();
    const at = t().combatants.find((c) => c.id === dropper)!.square;
    expect(await floor.drop(dropper!, spikes)).toBe(true);
    expect(packOf(game.view, dropper!)).not.toMatch(/iron_spikes/);
    expect(t().acting).not.toContain(dropper);
    expect(floor.within(at).map((i) => i.item_id)).toContain("iron_spikes");
    expect(said.join("\n")).toMatch(/drops the iron spike\b/);

    // Picked up again, by whoever can reach them first, on a later turn.
    for (let i = 0; i < 6 && floor.items.some((x) => x.item_id === "iron_spikes"); i++) {
      if (!t().round_open) await open();
      const who = t().acting.find((id) => floor.within(t().combatants.find((c) => c.id === id)!.square).some((x) => x.item_id === "iron_spikes"));
      if (who)
        expect(
          await floor.pickUp(
            who,
            floor.items.find((x) => x.item_id === "iron_spikes")!,
          ),
        ).toBe(true);
      else await game.send({ command_type: "end_tactical_turn" } as AnyCommand);
      if (game.view.mode !== "tactical") break;
    }
    expect(floor.items.some((x) => x.item_id === "iron_spikes")).toBe(false);
    expect(game.view.party.some((m) => JSON.stringify(m.inventory).includes("iron_spikes"))).toBe(true);

    // The goblins fall; the dagger is gathered up after the victory.
    for (let i = 0; i < 30 && game.view.mode === "tactical"; i++) {
      if (!t().round_open) {
        await game.send({ command_type: "declare_tactical_round", declarations: [] } as AnyCommand);
        continue;
      }
      const cmd = await quickPartyCommand(api, trial.sid, game.view);
      await game.send(cmd ?? ({ command_type: "end_tactical_turn" } as AnyCommand));
    }
    expect(game.view.mode).not.toBe("tactical");
    expect(floor.items).toEqual([]);
    expect(game.view.party.reduce((n, m) => n + daggers(game.view, m.id), 0)).toBeGreaterThanOrEqual(before);
    expect(said.join("\n")).toMatch(/Gathered after the fight, .* takes the dagger/);
    expect(store.get(`bx.game.floor.${trial.sid}`)).toBeUndefined();
  }, 300_000);

  it("does nothing while it's off", async () => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: buildProving().doc as unknown as Record<string, unknown>, role: "referee" });
    const trial = await startTrial(api, info.id!, await provingParty(api));
    await trial.ref({ command_type: "grant_item", character_id: trial.ids[0], item_id: "dagger", quantity: 1, spell_ids: [] });
    await trial.send({ command_type: "equip_item", character_id: trial.ids[0], item_id: "dagger" });
    const { game, floor } = shim(api, trial.sid, await trial.enter("fire-hall"));
    if (!tacticalOf(game.view)!.round_open) await game.send({ command_type: "declare_tactical_round", declarations: [] } as AnyCommand);
    const p = await turnPreview(api, trial.sid, trial.ids[0]!);
    const a = p.attacks.find((x) => x.weapon_id === "dagger" && x.kind === "missile")!;
    const before = daggers(game.view, trial.ids[0]!);
    await game.send({ command_type: "take_tactical_action", action: { character_id: trial.ids[0], action: "attack", targets: [a.target_id], weapon_id: "dagger", ammunition_id: null } } as AnyCommand);
    expect(daggers(game.view, trial.ids[0]!)).toBe(before);
    expect(floor.items).toEqual([]);
  }, 300_000);
});
