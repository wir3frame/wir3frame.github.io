// Every battle is on the grid: what a battle came to (game/after-battle.ts), and old games moved onto
// the grid when they're opened (game/onto-the-grid.ts).
import { describe, expect, it } from "vitest";
import type { AnyCommand } from "../src/engine/api";
import { foeLine, summarize } from "../src/game/after-battle";
import { ontoTheGrid } from "../src/game/onto-the-grid";
import { sendAsReferee } from "../src/module/runtime";
import { bootNodeEngine } from "./node-engine";
import { premadeParty } from "./premade-party";

type Ev = Parameters<typeof summarize>[0][number];
const ev = (e: Record<string, unknown>) => e as unknown as Ev;

describe("the summary after a battle", () => {
  const won = [
    ev({ event_type: "monster_defeated", group_id: "g1", template_id: "goblin", family_id: "goblin", group_label: "goblin", group_label_plural: "goblins", outcome: "slain" }),
    ev({ event_type: "monster_defeated", group_id: "g1", template_id: "goblin", family_id: "goblin", group_label: "goblin", group_label_plural: "goblins", outcome: "slain" }),
    ev({ event_type: "monster_defeated", group_id: "g1", template_id: "goblin", family_id: "goblin", group_label: "goblin", group_label_plural: "goblins", outcome: "routed" }),
    ev({ event_type: "monster_defeated", group_id: "g2", template_id: "hobgoblin", family_id: "hobgoblin", group_label: "Gharak", group_label_plural: "Gharaks", outcome: "slain" }),
    ev({ event_type: "battle_ended", code: "battle.ended.victory" }),
    ev({ event_type: "xp_awarded", character_id: "a", modified_award: 20, gained: 20 }),
    ev({ event_type: "xp_awarded", character_id: "b", modified_award: 0, gained: 0 }),
    ev({ event_type: "leveled_up", character_id: "a", level_before: 1, level_after: 2 }),
    ev({ event_type: "loot_dropped", item_ids: ["i1", "i2", "i3"], item_names: { i1: "sword", i2: "sword", i3: "shield" }, coins_gp_value: 12 }),
    ev({ event_type: "encounter_ended", outcome: "victory" }),
  ];

  it("names the foes beaten, the experience gained, new levels and what was left behind", () => {
    const s = summarize(won)!;
    expect(s.outcome).toBe("victory");
    expect(s.foes.map(foeLine)).toEqual(["2 goblins slain, 1 fled", "1 Gharak slain"]);
    expect(s.xp).toEqual([{ id: "a", gained: 20, level: 2 }]);
    expect(s.loot).toEqual(["sword ×2", "shield", "coins worth 12 gp"]);
  });

  it("has nothing to say when no battle ended, or the party lost", () => {
    expect(summarize([ev({ event_type: "xp_awarded", character_id: "a", gained: 5 })])).toBeNull();
    expect(summarize([ev({ event_type: "battle_ended", code: "battle.ended.defeat" })])).toBeNull();
  });

  it("tells a fight the party got away from from one it won", () => {
    expect(summarize([ev({ event_type: "battle_ended", code: "battle.ended.fled" }), ev({ event_type: "encounter_ended", outcome: "fled" })])!.outcome).toBe("away");
    expect(foeLine({ family: "orc", label: "orc", plural: "orcs", slain: 0, routed: 2 })).toBe("2 orcs fled");
  });
});

describe("an old game, made before every battle was on the grid", () => {
  it("moves onto the grid when it's opened, leaving a fight on the old board, and fights its next battle on the grid", async () => {
    const { api } = await bootNodeEngine();
    const ids = await premadeParty(api);
    const barrow = (await api.call("list_adventures", { query: { limit: 50 } })).items.find((a) => a.builtin)!;
    const dungeon = (await api.call("get_adventure_document", { path: { adventure_id: barrow.id! } })).payload.dungeons[0]!.id;
    const old = await api.call("create_session", { body: { adventure_id: barrow.id!, character_ids: ids, ruleset: { combat_mode: "abstract" } } });
    await api.call("rename_session", { path: { session_id: old.id }, body: { name: "My old game" } });
    const send = (sid: string, b: Record<string, unknown>) => api.call("send_command", { path: { session_id: sid }, body: b as AnyCommand, query: { include: "view" } });
    const spawn = (sid: string) =>
      sendAsReferee(api, sid, {
        command_type: "spawn_monsters",
        source: null,
        template_id: "goblin",
        count_dice: null,
        count_fixed: 2,
        distance_feet: 30,
        stance: null,
        aware: true,
        party_aware: true,
        stance_fixed: false,
      } as never);
    expect((await send(old.id, { command_type: "enter_dungeon", dungeon_id: dungeon })).accepted).toBe(true);
    await spawn(old.id);
    await send(old.id, { command_type: "engage_battle" });
    expect((await api.call("get_player_view", { path: { session_id: old.id } })).mode).toBe("battle");

    const moved = (await ontoTheGrid(api, old.id))!;
    expect(moved.leftFight).toBe(true);
    const path = { session_id: moved.id };
    expect(((await api.call("get_referee_view", { path, role: "referee" })).ruleset as { combat_mode: string }).combat_mode).toBe("tactical");
    expect((await api.call("get_session", { path })).name).toBe("My old game");
    expect((await api.call("get_player_view", { path })).mode).toBe("exploring");
    // The old session, and the saves made on the way, are gone.
    const sessions = (await api.call("list_sessions", { query: { limit: 50 } })).items.map((s) => s.id);
    expect(sessions).toContain(moved.id);
    expect(sessions).not.toContain(old.id);
    expect((await api.call("list_saves", { query: { limit: 50 } })).items).toEqual([]);

    await spawn(moved.id);
    await send(moved.id, { command_type: "engage_battle" });
    expect((await api.call("get_player_view", { path })).mode).toBe("tactical");
    // A game already on the grid is left as it is.
    expect(await ontoTheGrid(api, moved.id)).toBeNull();
  }, 300_000);
});
