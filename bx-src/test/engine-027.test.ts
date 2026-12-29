// What changed for BX with bxapi 0.27 and osrlib 4.0: a browser's database from bxapi 0.24 is converted
// at boot with every id kept, and the engine can run the wilderness: a hex map, marches, wandering
// monsters, and a fight that moves from long range onto the grid.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { type AnyCommand, type PlayerView, BxApi } from "../src/engine/api";
import { installEngine, type EngineManifest } from "../src/engine/install";
import { blankAdventure, payloadOf } from "../src/editor/model";
import { sendAsReferee } from "../src/module/runtime";
import { bootNodeEngine } from "./node-engine";
import { premadeParty } from "./premade-party";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { loadPyodide } from "pyodide";

const ROOT = join(import.meta.dirname, "..");

describe("a browser's database from bxapi 0.24", () => {
  // Made by bxapi 0.24.0 itself: a party of six in the Barrow, a save of it, and an uploaded adventure.
  const old = gunzipSync(readFileSync(new URL("./fixtures/bx-layout-4.db.gz", import.meta.url)));

  it("is converted at boot, keeps every id, plays on, and leaves the old file beside it", async () => {
    const E = join(ROOT, "public", "engine");
    const manifest = JSON.parse(await readFile(join(E, "manifest.json"), "utf8")) as EngineManifest;
    const py = await loadPyodide({ indexURL: join(E, manifest.pyodideDir) + "/" });
    py.FS.mkdirTree("/data");
    py.FS.writeFile("/data/bx.db", old);
    const bxhost = await readFile(join(ROOT, "engine", "bxhost.py"), "utf8");
    const before = JSON.parse(py.runPython(`
import json, sqlite3
c = sqlite3.connect("/data/bx.db")
out = json.dumps({t: [r[0] for r in c.execute(f"SELECT id FROM {t} ORDER BY id")] for t in ("sessions", "saves", "characters", "adventures")})
c.close()
out`) as string) as Record<string, string[]>;
    expect(before).toMatchObject({ sessions: [expect.any(String)], saves: [expect.any(String)], adventures: [expect.any(String)] });
    await installEngine(py, manifest, async (p) => new Uint8Array(await readFile(join(E, p))), bxhost, "/data/bx.db", "bx");
    const host = py.pyimport("bxhost");
    const transport = {
      async request(q: { method: string; path: string; query: string; body: string | null; role: string }) {
        const r = await host.request(q.method, q.path, q.query, q.body, q.role);
        const o = r.toJs({ dict_converter: Object.fromEntries });
        r.destroy();
        return o;
      },
    };
    const api = new BxApi(transport as never, "player");
    const [s] = (await api.call("list_sessions", { query: { limit: 10 } })).items;
    expect(s).toMatchObject({ id: before.sessions![0], name: "Old friends", mode: "exploring", ruleset: { combat_mode: "tactical", referee: "present" } });
    expect((await api.call("list_saves", { query: { limit: 10 } })).items.map((x) => [x.id, x.label])).toEqual([[before.saves![0], "At the door"]]);
    expect((await api.call("list_adventures", { query: { limit: 10 } })).items.find((a) => !a.builtin)).toMatchObject({ id: before.adventures![0], name: "My barrow" });
    const moved = await api.call("send_command", { path: { session_id: s!.id }, body: { command_type: "move_party", direction: "east" } as AnyCommand });
    expect(moved.accepted, JSON.stringify(moved.rejections)).toBe(true);
    const restored = await api.call("restore_save", { path: { save_id: before.saves![0]! }, body: {} as never });
    expect(restored.mode).toBe("exploring");
    expect(JSON.parse(py.runPython("import os, json; json.dumps(sorted(f for f in os.listdir('/data') if f.endswith('.db')))") as string)).toEqual(["bx-layout-4.db", "bx.db"]);
    // Booting again changes nothing.
    expect(py.runPython("bxhost.bring_up_to_date('/data/bx.db')")).toBe(false);
  }, 120_000);
});

describe("the wilderness", () => {
  it("marches over hexes to a dungeon, and moves a fight at long range onto the grid", async () => {
    const { player: api } = await bootNodeEngine();
    const doc = blankAdventure("Hex test");
    const p = payloadOf(doc);
    doc.schema_version = 7;
    doc.engine_version = "4.0.0";
    const dungeon = p.dungeons[0]!;
    dungeon.levels[0]!.entrance = [0, 0];
    p.setting = {
      id: "vale",
      name: "The Vale",
      region: {
        rows: ["PPP", "PPP"],
        legend: { P: "clear" },
        routes: [{ kind: "road", name: "The road", path: ["0101", "0201", "0301"] }],
        places: [],
        zones: [{ id: "all", hexes: ["0101", "0201", "0301", "0102", "0202", "0302"], chance_in_six: 0, table: null }],
        charted: ["0101"],
      },
      towns: [{ id: "alder", at: "0101", town: { ...p.town, name: "Alder" } }],
      monsters: [],
      dawn_hour: 6,
      dusk_hour: 18,
    };
    p.placement = { town: "alder", dungeons: { [dungeon.id]: { at: "0201", charted: false, shown_when: null } }, flags: {}, guided_when: [] };
    const info = await api.call("upload_adventure", { body: doc as never, role: "referee" });
    const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: await premadeParty(api), seed: 7, ruleset: { combat_mode: "tactical", encumbrance: "none" } } as never, role: "referee" });
    const path = { session_id: s.id };
    let v: PlayerView = await api.call("get_player_view", { path });
    const send = async (body: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, query: { include: "view" }, body: body as AnyCommand });
      expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
      v = o.view!;
    };
    expect(v.travel!.chart.sites).toEqual([]);
    await send({ command_type: "set_out" });
    expect(v.mode).toBe("traveling");
    await send({ command_type: "travel", direction: "southeast" });
    expect(v.travel!.at).toBe("0201");
    expect(v.travel!.entrances.map((e) => e.dungeon_id)).toEqual([dungeon.id]);

    await sendAsReferee(api, s.id, { command_type: "spawn_monsters", source: null, template_id: "orc", count_fixed: 1, distance_feet: 420, stance: "attacks", aware: true, party_aware: true } as never);
    v = await api.call("get_player_view", { path });
    expect(v.mode).toBe("battle");
    for (let i = 0; i < 10 && v.mode === "battle"; i++)
      await send({ command_type: "resolve_battle_round", declarations: v.encounter!.declarers.map((id) => ({ character_id: id, action: "move", move: "close", target_group_id: v.encounter!.groups[0]!.id })) });
    expect(v.mode).toBe("tactical");
    expect(v.encounter!.tactical).toMatchObject({ width: 37, height: 25 });
  }, 120_000);
});
