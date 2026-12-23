// What changed for BX with bxapi 0.24 and osrlib 2.36: games begun on the old engine carry on, failed
// quests stay in the list, custom monsters keep the description players read, and level 0 isn't a class.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type AdventureDocument, type AnyCommand, parseJson, type PlayerView } from "../src/engine/api";
import { payloadOf } from "../src/editor/model";
import { buildProving, PROVING_DUNGEON } from "../src/game/adventures/proving-source";
import { quickPartyCommand, tacticalOf } from "../src/game/tactical";
import { describeMonsters } from "../src/module/bxmod";
import { sendAsReferee } from "../src/module/runtime";
import { bootNodeEngine } from "./node-engine";
import { provingParty } from "./proving";

const SAVE = readFileSync(new URL("./fixtures/save-022-battle.json", import.meta.url), "utf8");

describe("bxapi 0.24 and osrlib 2.36", () => {
  it("carries on a game saved by bxapi 0.22 in the middle of a battle", async () => {
    const { player: api } = await bootNodeEngine();
    const doc = parseJson(SAVE) as { engine_version: string };
    expect(doc.engine_version).toBe("2.33.0");
    const saved = await api.call("import_save", { body: doc as never, role: "referee" });
    const s = await api.call("restore_save", { path: { save_id: saved.id }, body: {} as never });
    const path = { session_id: s.id };
    let v: PlayerView = await api.call("get_player_view", { path });
    expect(v.mode).toBe("tactical");
    expect(v.party.map((m) => m.name)).toEqual(["Brenna", "Durgin", "Tomas", "Wren", "Ilse", "Imra"]);
    expect(v.party.every((m) => m.kind === "player_character")).toBe(true);
    expect(v.companions).toEqual([]);
    // The fight plays to its end under Quick.
    const send = async (body: AnyCommand) => {
      const o = await api.call("send_command", { path, query: { include: "view" }, body });
      expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
      v = o.view!;
    };
    for (let i = 0; i < 400 && tacticalOf(v); i++) await send((await quickPartyCommand(api, s.id, v))!);
    expect(tacticalOf(v)).toBeNull();
  }, 120_000);

  it("keeps a failed quest in the list, marked as failed", async () => {
    const { player: api } = await bootNodeEngine();
    const doc = buildProving().doc;
    payloadOf(doc).quests.push({
      id: "errand",
      name: "The errand",
      activation: null,
      failure: { pattern: { pattern_type: "flag_set", key: "too_late", value: true }, conditions: [] },
      objectives: [{ id: "o", name: "Be in time", when: { pattern: { pattern_type: "flag_set", key: "in_time", value: true }, conditions: [] }, hidden: false, reveal_when: null, narrative: null }],
      rewards: [],
      completion: "all",
      concludes_adventure: false,
      narrative: null,
    });
    const info = await api.call("upload_adventure", { body: doc as never, role: "referee" });
    const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: await provingParty(api), seed: 4 }, role: "referee" });
    const status = async () => (await api.call("get_player_view", { path: { session_id: s.id } })).quests.map((q) => [q.id, q.status]);
    expect(await status()).toEqual([["errand", "active"]]);
    await sendAsReferee(api, s.id, { command_type: "set_flag", source: null, key: "too_late", value: true } as AnyCommand);
    expect(await status()).toEqual([["errand", "failed"]]);
  }, 120_000);

  it("shows players a custom monster's description, in modules from before player_intro too", async () => {
    const { player: api } = await bootNodeEngine();
    const goblin = (await api.call("get_monster", { path: { monster_id: "goblin" } })) as unknown as Record<string, unknown>;
    const made = (engine_version: string): AdventureDocument => {
      const doc = buildProving().doc;
      const { player_intro: _, ...old } = goblin;
      payloadOf(doc).monsters.push({ ...old, id: "snag", name: "Snag", display_name: "Snag", display_name_plural: "Snags", intro: "He has your mother's ring." } as never);
      doc.engine_version = engine_version;
      describeMonsters(doc);
      return doc;
    };
    const met = async (doc: AdventureDocument) => {
      const info = await api.call("upload_adventure", { body: doc as never, role: "referee" });
      const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: await provingParty(api), seed: 4 }, role: "referee" });
      const path = { session_id: s.id };
      await api.call("send_command", { path, body: { command_type: "enter_dungeon", dungeon_id: PROVING_DUNGEON } as AnyCommand });
      await sendAsReferee(api, s.id, { command_type: "spawn_monsters", source: null, template_id: "snag", count_fixed: 1, distance_feet: 30, stance: "hostile", aware: true, party_aware: true } as never);
      return (await api.call("get_player_view", { path })).encounter!.groups[0]!.intro;
    };
    expect(await met(made("2.4.0"))).toBe("He has your mother's ring.");
    // From 2.36 on, an intro without a player_intro is the referee's own note.
    expect(await met(made("2.36.0"))).toBe("");
  }, 120_000);

  it("lists the normal human at level 0, which character creation leaves out", async () => {
    const { player: api } = await bootNodeEngine();
    const { items } = await api.call("list_classes", { query: { limit: 100 } });
    expect(items.filter((c) => c.max_level === 0).map((c) => c.id)).toEqual(["normal_human"]);
    expect(items.filter((c) => c.max_level > 0)).toHaveLength(7);
  }, 120_000);
});
