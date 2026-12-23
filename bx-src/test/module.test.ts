// Phase 6: the module format and the event runtime. The demo module validates against osrlib and
// its own ids, the validator catches broken references, and the module plays to victory through
// its dialog, a Who Tries, a password, a random event and a two-quest chain, with every result
// kept in the session's save.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { premadeParty } from "./premade-party";
import type { AnyCommand, PlayerView } from "../src/engine/api";
import { copySidecar, pack, unpack } from "../src/module/bxmod";
import { type EventUI, EventRuntime, type Page, sendAsReferee } from "../src/module/runtime";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";

const TEXT = readFileSync(fileURLToPath(new URL("../src/game/adventures/greyfen.bxmod.json", import.meta.url)), "utf8");

describe("module format", () => {
  it("reads a .bxmod and a plain adventure document", () => {
    const mod = unpack(TEXT);
    expect(mod.adventure.payload.name).toBe("The Bell of Greyfen");
    expect(mod.bx?.events?.length).toBeGreaterThan(5);
    const plain = unpack(JSON.stringify(mod.adventure));
    expect(plain.bx).toBeNull();
    const again = unpack(JSON.stringify(pack(mod.adventure, mod.bx)));
    expect(again.bx).toEqual(mod.bx);
    expect(() => unpack("{}")).toThrow(/neither/);
  });

  it("validates the demo module against osrlib and its own ids", async () => {
    const { api } = await bootNodeEngine();
    const { adventure, bx } = unpack(TEXT);
    const check = await api.call("validate_adventure", { body: adventure as unknown as Record<string, unknown> });
    expect(check.valid, JSON.stringify(check).slice(0, 600)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    const issues = validateSidecar(bx, adventure, { items: new Set(["torch"]), monsters: new Set(["giant_rat"]) });
    expect(issues).toEqual([]);
  }, 120000);

  it("catches broken references", () => {
    const { adventure, bx } = unpack(TEXT);
    const broken = structuredClone(bx!) as Sidecar;
    broken.events!.push(
      { id: "x1", trigger: { on: "area", dungeon: "cellar", level: 1, area: "nowhere" }, steps: [{ do: "chain", event: "missing" }] },
      { id: "x2", trigger: { on: "cell", dungeon: "cellar", level: 9, x: 0, y: 0 }, steps: [{ do: "say", npc: "nobody", text: "hi" }] },
      { id: "x3", trigger: { on: "town" }, conditions: [{ flag: "never.set", set: true }], steps: [{ do: "referee", command: { command_type: "grant_item", character_id: "@first", item_id: "no-such-thing", quantity: 1 } }] },
      { id: "x3", trigger: { on: "town" }, steps: [{ do: "referee", command: { command_type: "use_stairs" } }, { do: "who_tries", text: "", ability: "luck" as "str", success: [], failure: [] }] },
    );
    const issues = validateSidecar(broken, adventure, { items: new Set(["torch"]) });
    const text = issues.map((i) => `${i.level} ${i.path}: ${i.message}`).join("\n");
    expect(text).toMatch(/No area "nowhere"/);
    expect(text).toMatch(/No event "missing"/);
    expect(text).toMatch(/No level 9/);
    expect(text).toMatch(/No NPC "nobody"/);
    expect(text).toMatch(/No item "no-such-thing"/);
    expect(text).toMatch(/"x3" is used twice/);
    expect(text).toMatch(/can't send "use_stairs"/);
    expect(text).toMatch(/ability: Must be one of/);
    expect(text).toMatch(/warning .*Nothing in the module sets flag "never.set"/);
  });

  it("checks a module's hiring settings", () => {
    const { adventure, bx } = unpack(TEXT);
    const paths = (hirelings: unknown) => validateSidecar({ ...bx!, hirelings } as Sidecar, adventure).filter((i) => i.path.startsWith("hirelings")).map((i) => i.path);
    for (const good of [undefined, {}, { most: 0 }, { most: 3, trades: ["thief", "porter"], levels_below: 5 }, { trades: [] }]) expect(paths(good)).toEqual([]);
    expect(paths([])).toEqual(["hirelings"]);
    expect(paths({ most: 4, trades: ["wizard"], levels_below: 1.5 }).sort()).toEqual(["hirelings.levels_below", "hirelings.most", "hirelings.trades"]);
  });
});

/** A player who answers from a list of preferred buttons, picks the strongest member, and knows the password. */
class ScriptedPlayer implements EventUI {
  pages: Page[] = [];
  prefer: string[] = [];
  async page(p: Page) {
    this.pages.push(p);
    const i = p.buttons.findIndex((b) => this.prefer.includes(b));
    return i < 0 ? 0 : i;
  }
  async input(p: Page) {
    this.pages.push(p);
    return "Vesper";
  }
  async pickMember(p: Page, members: PlayerView["party"]) {
    this.pages.push(p);
    const ability = /Strength/.test(p.text) ? "str" : "cha";
    const score = (m: PlayerView["party"][number]) => (m.scores as unknown as Record<string, number>)[ability] ?? 0;
    return [...members].sort((a, b) => score(b) - score(a))[0]!.id;
  }
  saw(re: RegExp) {
    return this.pages.some((p) => re.test(p.text));
  }
}

describe("copying an adventure", () => {
  it("keeps BX's extras, pointed at the copy, and leaves the original's alone", () => {
    const { adventure, bx } = unpack(readFileSync(fileURLToPath(new URL("../src/game/adventures/blackspur.bxmod.json", import.meta.url)), "utf8"));
    const original = bx!;
    const before = JSON.stringify(original);
    const copy = copySidecar(original, "My Blackspur");
    expect(copy.adventure).toBe("My Blackspur");
    expect(copy.events).toEqual(original.events);
    expect(copy.levels).toEqual(original.levels);
    expect(copy.title).toEqual(original.title);
    expect(Object.keys(copy.set_pieces ?? {})).toContain("blackspur:1:warlord-hall");
    expect(copy.set_pieces).toEqual(original.set_pieces);
    copy.events!.pop();
    expect(JSON.stringify(original)).toBe(before);
    const renamed = { ...adventure, payload: { ...adventure.payload, name: "My Blackspur" } };
    expect(validateSidecar(copy, renamed).filter((i) => i.level === "error")).toEqual([]);
  });

  it("starts an empty one when the original has none", () => {
    expect(copySidecar(null, "Plain")).toMatchObject({ adventure: "Plain", events: [] });
  });
});

describe("the event runtime", () => {
  it("plays the Bell of Greyfen to victory", async () => {
    // Played as the browser plays it: the game's client is the player's, the runtime asks as referee.
    const { player: api } = await bootNodeEngine();
    const { adventure, bx } = unpack(TEXT);
    const info = await api.call("upload_adventure", { body: adventure as unknown as Record<string, unknown>, role: "referee" });
    const character_ids = await premadeParty(api);
    const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 5 }, role: "referee" });
    const path = { session_id: session.id };
    let view = await api.call("get_player_view", { path });
    const log: string[] = [];
    const host = {
      api,
      sessionId: () => session.id,
      view: () => view,
      async referee(cmd: AnyCommand) {
        const r = await sendAsReferee(api, session.id, cmd);
        log.push(...r.messages);
        view = await api.call("get_player_view", { path });
        return r.outcome;
      },
      say: (t: string) => void log.push(t),
    };
    const ui = new ScriptedPlayer();
    let rt = new EventRuntime(host, bx!, ui);
    const send = async (body: AnyCommand) => {
      const o = await api.call("send_command", { path, body, query: { include: "view" } });
      expect(o.accepted, `${body.command_type}: ${JSON.stringify(o.rejections)}`).toBe(true);
      log.push(...o.messages);
      view = o.view!;
      await rt.afterChange();
    };
    const flags = async () => (await api.call("get_referee_view", { path, role: "referee" })).flags as Record<string, unknown>;
    const at = () => (view.location.position ?? []).join(",");

    // A new game: the start text, then the reeve in town.
    await rt.opened();
    expect(ui.pages[0]?.text).toMatch(/Mist hangs over Greyfen/);
    expect(rt.actions().map((a) => a.label)).toEqual(["Visit the reeve"]);
    ui.prefer = ["We'll go."];
    await rt.runAction("reeve");
    expect((await flags())["reeve.met"]).toBe(true);
    expect(view.journal.at(-1)).toMatchObject({ speaker: "Reeve Maud" });

    // Into the cellar: the landing's text plays once.
    await send({ command_type: "enter_dungeon", dungeon_id: "cellar" } as AnyCommand);
    expect(ui.saw(/Your light shakes on wet brick/)).toBe(true);
    await send({ command_type: "move_party", direction: "east" } as AnyCommand);
    expect(at()).toBe("1,1");
    expect(rt.actions().map((a) => a.id)).toEqual(["grate"]);

    // The hermit: ask, agree to fetch the bell. The quest starts from the flag.
    await send({ command_type: "move_party", direction: "east" } as AnyCommand);
    await send({ command_type: "move_party", direction: "north" } as AnyCommand);
    expect(ui.saw(/Visitors! Sit, sit/)).toBe(true);
    ui.prefer = ["What are you guarding down here?", "We'll bring it."];
    await rt.runAction("talk-hermit");
    expect((await flags())["hermit.mood"]).toBe("glad");
    expect(view.quests.map((q) => q.id)).toContain("hermit-bell");

    // The grate: Who Tries on Strength, until it gives.
    await send({ command_type: "move_party", direction: "south" } as AnyCommand);
    for (let i = 0; i < 12 && !(await flags())["grate.open"]; i++) await rt.runAction("grate");
    expect((await flags())["grate.open"]).toBe(true);
    expect(rt.actions().map((a) => a.id)).not.toContain("grate");

    // A save now keeps every event's result.
    const save = await api.call("save_session", { path, body: { label: "grate open" } });

    // The reliquary: the bell, then the password and the bell for the hermit.
    await send({ command_type: "move_party", direction: "east" } as AnyCommand);
    expect(at()).toBe("3,1");
    await send({ command_type: "take_treasure", feature_id: "bell_niche" } as AnyCommand);
    expect((await flags())["bell.found"]).toBe(true);
    await send({ command_type: "move_party", direction: "west" } as AnyCommand);
    await send({ command_type: "move_party", direction: "north" } as AnyCommand);
    ui.prefer = ["What's the word on the reliquary door?"];
    await rt.runAction("talk-hermit");
    expect((await flags())["hermit.trusts"]).toBe(true);
    ui.prefer = ["Here's your bell."];
    await rt.runAction("talk-hermit");
    const f = await flags();
    expect(f["bell.shown"]).toBe(true);
    expect(f["quest.bell"]).toBe("done");
    expect(view.quests.map((q) => q.id)).toContain("drowned-choir");

    // The mere: ring until the choir answers. Rats may come instead; the referee clears them.
    await send({ command_type: "move_party", direction: "south" } as AnyCommand);
    await send({ command_type: "move_party", direction: "south" } as AnyCommand);
    expect(at()).toBe("2,2");
    for (let i = 0; i < 12 && view.mode !== "victory"; i++) {
      await rt.runAction("ring");
      if (view.mode === "encounter") {
        await host.referee({ command_type: "end_encounter" } as AnyCommand);
        await rt.afterChange();
      }
    }
    expect(ui.saw(/Voices rise out of the mere/)).toBe(true);
    expect(view.mode).toBe("victory");

    // Restoring the save: the start text and fired events don't play again; the grate stays open.
    const restored = await api.call("restore_save", { path: { save_id: save.id }, body: {} });
    const rpath = { session_id: restored.id };
    view = await api.call("get_player_view", { path: rpath });
    const rui = new ScriptedPlayer();
    rt = new EventRuntime({ ...host, sessionId: () => restored.id }, bx!, rui);
    await rt.opened();
    expect(rui.pages).toEqual([]);
    expect(rt.actions().map((a) => a.id)).toEqual([]);
    expect((await api.call("get_referee_view", { path: rpath, role: "referee" })).flags).toMatchObject({ "grate.open": true, "hermit.asked": true, "bx.fired.landing": true });
  }, 120000);
});
