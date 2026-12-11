// Phase 1 checkpoint, end to end: the Barrow plays to victory through bxapi in Pyodide, and saves
// restore play exactly, including from an exported save document and across an engine restart.
import { describe, expect, it } from "vitest";
import { BARROW_RULES, nextBarrowCommand, playBarrow } from "../src/debug/barrow-script";
import { SIX, premadeParty } from "./premade-party";
import { bootNodeEngine } from "./node-engine";

describe("the Barrow", () => {
  it("plays to victory through the API", async () => {
    const { api } = await bootNodeEngine();
    const character_ids = await premadeParty(api, SIX);
    const session = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids, seed: 7, ruleset: BARROW_RULES } });
    const { steps, mode } = await playBarrow(api, session.id);
    const last = steps.at(-1)!.outcome;
    expect(mode).toBe("victory");
    expect(last.ended).toBe(true);
    const types = last.events.map((e) => e.event_type);
    expect(types).toContain("quest_completed");
    expect(types).toContain("adventure_completed");
    // The guard room's goblins are fought on the grid.
    expect(steps.some((s) => s.command.command_type === "declare_tactical_round")).toBe(true);
    expect(steps.some((s) => s.command.command_type === "resolve_battle_round")).toBe(false);
  }, 300_000);

  it("restores a save mid-battle and replays the same results", async () => {
    const { api } = await bootNodeEngine();
    const character_ids = await premadeParty(api, SIX);
    const session = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids, seed: 11, ruleset: BARROW_RULES } });
    const sid = { session_id: session.id };
    // Play until the battle starts, then save.
    let view = await api.call("get_player_view", { path: sid });
    while (view.mode !== "tactical") {
      const o = await api.call("send_command", { path: sid, query: { include: "view" }, body: (await nextBarrowCommand(api, session.id, view, view.mode))! });
      view = o.view!;
    }
    const save = await api.call("save_session", { path: sid, body: { label: "before the first round" } });
    const document = await api.call("get_save_document", { path: { save_id: save.id } });

    // The rest of the game from the live session...
    const original = await playBarrow(api, session.id);
    // ...from the save restored into a new session...
    const restored = await api.call("restore_save", { path: { save_id: save.id }, body: {} });
    const again = await playBarrow(api, restored.id);
    // ...and from the exported document, imported into a fresh engine.
    const other = await bootNodeEngine();
    const imported = await other.api.call("import_save", { body: document });
    const fromDoc = await other.api.call("restore_save", { path: { save_id: imported.id }, body: {} });
    const third = await playBarrow(other.api, fromDoc.id);

    const messages = (r: typeof original) => r.steps.flatMap((s) => s.outcome.messages);
    expect(original.mode).toBe("victory");
    expect(messages(again)).toEqual(messages(original));
    expect(messages(third)).toEqual(messages(original));
  }, 300_000);

  it("keeps stored data in its database file across an engine restart", async () => {
    const path = `/tmp/bx-restart-${Date.now()}.db`;
    // Pyodide's file system is per instance, so copy the file between the two engines.
    const first = await bootNodeEngine(path);
    const ids = await premadeParty(first.api);
    const session = await first.api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: ids, seed: 3 } });
    await first.api.call("save_session", { path: { session_id: session.id }, body: { label: "kept" } });
    first.py.runPython("import bxhost; bxhost._app.state.db.close()");
    const files = ["", "-wal", "-shm"].map((s) => path + s).filter((p) => first.py.FS.analyzePath(p).exists);
    const copies = files.map((p) => [p, first.py.FS.readFile(p)] as const);

    const second = await bootNodeEngine(":memory:");
    for (const [p, data] of copies) second.py.FS.writeFile(p, data);
    second.py.runPython(`import bxhost; bxhost.start(${JSON.stringify(path)})`);
    const saves = await second.api.call("list_saves");
    expect(saves.items.map((s) => s.label)).toContain("kept");
    const characters = await second.api.call("list_characters");
    expect(characters.items.map((c) => c.name).sort()).toEqual(["Brenna", "Tomas", "Wren"]);
  }, 300_000);
});
