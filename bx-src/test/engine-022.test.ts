// What BX took up with bxapi 0.22 and osrlib 2.33: features the party works, descriptions that change,
// weapons readied in a fight, and players' hit points among a battle's events.
import { describe, expect, it } from "vitest";
import type { AnyCommand, PlayerView } from "../src/engine/api";
import type { Adventure } from "../src/engine/bxapi";
import { addFeature, payloadOf } from "../src/editor/model";
import { PROVING_DUNGEON, buildProving } from "../src/game/adventures/proving-source";
import { adventureOf, currentLevel, usableHere } from "../src/game/map";
import { beatsFor, sceneFrom } from "../src/game/playback";
import { magicUsable, readyCommand, tacticalOf, turnPreview } from "../src/game/tactical";
import { named, worthSaying } from "../src/game/words";
import { sendAsReferee } from "../src/module/runtime";
import { bootNodeEngine } from "./node-engine";
import { provingParty, startTrial } from "./proving";

describe("what osrlib 2.33 adds", () => {
  it("offers a lever where the party stands, and a trigger and a changed description answer it", async () => {
    const { player: api } = await bootNodeEngine();
    const doc = buildProving().doc;
    const p = payloadOf(doc) as unknown as Adventure;
    const d = p.dungeons[0]!;
    const l = d.levels[0]!;
    const [x, y] = l.entrance!;
    const f = addFeature(l, x, y);
    f.use = { label: "Pull the lever", requires: null, turns: 1 };
    f.description = "A lever, up.";
    f.description_when = [{ condition: { condition_type: "flag_equals", key: "lever", value: true, negate: false }, text: "A lever, down." }];
    p.triggers.push({
      id: "lever-pulled",
      when: { pattern_type: "feature_used", dungeon_id: d.id, level_number: l.number, feature_id: f.id },
      conditions: [],
      consequences: [{ command_type: "set_flag", source: null, key: "lever", value: true }],
      narrative: null,
      repeatable: false,
    } as never);
    const info = await api.call("upload_adventure", { body: doc as never, role: "referee" });
    const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: await provingParty(api), seed: 4 }, role: "referee" });
    const path = { session_id: s.id };
    const send = async (body: AnyCommand): Promise<PlayerView> => {
      const o = await api.call("send_command", { path, query: { include: "view" }, body });
      expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
      return o.view!;
    };
    let v = await send({ command_type: "enter_dungeon", dungeon_id: d.id } as AnyCommand);
    const lever = usableHere(v);
    expect(lever.map((z) => [z.use_label, z.description, z.use_rejections.length])).toEqual([["Pull the lever", "A lever, up.", 0]]);
    v = await send({ command_type: "use_feature", feature_id: lever[0]!.id });
    expect(usableHere(v)[0]!.description).toBe("A lever, down.");
    // From anywhere else, the engine doesn't know it, and BX draws no button.
    const away = l.areas.flatMap((a) => a.cells).find(([cx, cy]) => cx !== x || cy !== y)!;
    await sendAsReferee(api, s.id, { command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: d.id, level_number: l.number, position: away, facing: "north" } } as never);
    v = await api.call("get_player_view", { path });
    expect(currentLevel(v)!.features.some((z) => z.use_label)).toBe(true);
    if (v.mode === "exploring") expect(usableHere(v)).toEqual([]);
  }, 300_000);

  for (const free of [false, true])
    it(`readies a weapon from the pack on the grid${free ? ", free when the rule says so" : ", as the member's action"}`, async () => {
      const { player: api } = await bootNodeEngine();
      const info = await api.call("upload_adventure", { body: buildProving().doc as never, role: "referee" });
      const chars = await provingParty(api);
      const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: chars, seed: 5, ruleset: { combat_mode: "tactical", tactical_side_turns: "combatants", readying_takes_action: !free } }, role: "referee" });
      const path = { session_id: s.id };
      let v = await api.call("get_player_view", { path });
      const who = v.party[0]!.id;
      const referee = async (b: unknown) => expect((await sendAsReferee(api, s.id, b as AnyCommand)).outcome.accepted, JSON.stringify(b)).toBe(true);
      await referee({ command_type: "grant_item", source: null, character_id: who, item_id: "hand_axe", quantity: 1, spell_ids: [] });
      const send = async (body: AnyCommand) => {
        const o = await api.call("send_command", { path, query: { include: "view" }, body });
        expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
        v = o.view!;
        return o;
      };
      await send({ command_type: "enter_dungeon", dungeon_id: PROVING_DUNGEON } as AnyCommand);
      await referee({ command_type: "spawn_monsters", source: null, template_id: "goblin", count_fixed: 1, distance_feet: 20, stance: "attacks", aware: true, party_aware: true });
      v = await api.call("get_player_view", { path });
      if (v.mode === "encounter") await send({ command_type: "engage_battle" } as AnyCommand);
      for (let n = 0; n < 6 && !tacticalOf(v)?.acting.includes(who); n++) await send((tacticalOf(v)!.round_open ? { command_type: "end_tactical_turn" } : { command_type: "declare_tactical_round", declarations: [] }) as AnyCommand);
      const option = (await turnPreview(api, s.id, who)).magic.find((o) => o.action === "ready_item" && o.item_id === "hand_axe")!;
      expect(magicUsable(option)).toBe(true);
      expect(v.encounter!.readying_takes_action).toBe(!free);
      const o = await send(readyCommand(who, "hand_axe", free));
      expect(o.events.some((e) => e.event_type === "item_readied")).toBe(true);
      expect(tacticalOf(v)?.acting.includes(who) ?? false, "still has a turn to take").toBe(free);
    }, 300_000);

  it("plays a breath at everyone it catches, with their hit points reported in between", async () => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: buildProving().doc as never, role: "referee" });
    const trial = await startTrial(api, info.id!, await provingParty(api));
    const t = tacticalOf(await trial.enter("fire-hall"))!;
    const scene = sceneFrom(t);
    const foe = t.combatants.find((c) => c.side === "monsters")!.id;
    const pcs = t.combatants.filter((c) => c.side === "party").map((c) => c.id);
    const events = pcs.flatMap((id) => [
      { event_type: "saving_throw_rolled", category: "breath", target_id: id },
      { event_type: "damage_dealt", target_id: id, attacker_id: foe, amount: 5, keys: ["cold"] },
      { event_type: "hit_points_reported", target_id: id, current_hp: 5, max_hp: 10 },
    ]);
    let caught = 0;
    for (const b of beatsFor(events as never, scene)) {
      b.start?.(scene);
      b.at(scene, 0.5);
      if (scene.spell?.look === "breath") caught = Math.max(caught, scene.spell.to.length);
      b.at(scene, 1);
    }
    expect(caught).toBe(pcs.length);
  }, 300_000);

  it("leaves members' hit points out of the log, and names who shared a ration", () => {
    expect(worthSaying("character-0001 is at 3/8 hit points.")).toBe(false);
    expect(worthSaying("character-0001 takes 5 damage.")).toBe(true);
    expect(named("character-0001 eats a ration from character-0002's pack.", new Map([["character-0001", "Brenna"], ["character-0002", "Tomas"]]))).toBe("Brenna eats a ration from Tomas's pack.");
  });

  it("finds a game's adventure again after a newer copy replaced the one it was begun with", () => {
    const items = [{ id: "adv_new", name: "Blackspur" }, { id: "adv_x", name: "Sunstone" }];
    expect(adventureOf(items, "adv_x", "Sunstone")).toBe("adv_x");
    expect(adventureOf(items, "adv_old", "Blackspur")).toBe("adv_new");
    expect(adventureOf(items, null, "Elsewhere")).toBeNull();
  });
});
