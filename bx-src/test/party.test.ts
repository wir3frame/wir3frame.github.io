// BX's party: at most six characters and three hirelings. A bigger party gets bxapi's own
// `party_invalid` refusal, and hirelings are kept apart from the characters.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type AnyCommand, ApiError, type PlayerView } from "../src/engine/api";
import { characters, hirelings } from "../src/game/company";
import { hire } from "../src/game/hiring";
import { carryParty } from "../src/game/journey";
import { premadeAt } from "../src/game/premades/pool";
import { unpack } from "../src/module/bxmod";
import { sendAsReferee } from "../src/module/runtime";
import { closeSetPieceCells } from "../src/module/setpiece-place";
import { HANDS, hireHands, TERMS } from "./company";
import { bootNodeEngine } from "./node-engine";
import { premadeParty, SIX } from "./premade-party";

const refusal = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => e,
  );

describe("the party limit", () => {
  it("starts a game with six characters at most", async () => {
    const { api } = await bootNodeEngine();
    const ids = [...(await premadeParty(api, SIX)), ...(await premadeParty(api, ["Sela"]))];
    const tooMany = await refusal(api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: ids } }));
    expect(tooMany).toBeInstanceOf(ApiError);
    expect((tooMany as ApiError).status).toBe(422);
    expect((tooMany as ApiError).problem.code).toBe("party_invalid");
  }, 120_000);

  it("adds three hirelings to six characters, and nobody more", async () => {
    const { api } = await bootNodeEngine();
    const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: await premadeParty(api, SIX) } });
    const path = { session_id: s.id };
    const ids = await hireHands(api, s.id);
    const v = await api.call("get_player_view", { path });
    expect(characters(v).map((m) => m.name)).toEqual(SIX);
    expect(hirelings(v).map((m) => m.name)).toEqual(HANDS);
    expect(hirelings(v).map((m) => m.id)).toEqual(ids);
    expect(hirelings(v)[0]!.retainer).toMatchObject({ employer_id: v.party[0]!.id, ...TERMS });
    expect(v.party_columns).toBe(3);

    const garrick = (await premadeAt("Bram", 1))!;
    expect(String(await refusal(hire(api, s.id, garrick, v.party[0]!.id, TERMS)))).toMatch(/only 3 hirelings/);
    const tenth = await refusal(api.call("send_command", { path, body: { command_type: "add_member", source: null, character: { ...garrick, id: null } } as unknown as AnyCommand }));
    expect((tenth as ApiError).problem.code).toBe("party_invalid");

    // A save keeps all nine, and who is hired.
    const save = await api.call("save_session", { path, body: { label: "Nine" } });
    const doc = await api.call("get_save_document", { path: { save_id: save.id } });
    const again = await api.call("import_save", { body: doc as never });
    const back = await api.call("restore_save", { path: { save_id: again.id }, body: {} as never });
    const w = await api.call("get_player_view", { path: { session_id: back.id } });
    expect([characters(w).length, hirelings(w).length]).toEqual([6, 3]);
  }, 120_000);

  it("widens a lone character's march when others are hired", async () => {
    const { api } = await bootNodeEngine();
    const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: await premadeParty(api, ["Brenna"]) } });
    await hireHands(api, s.id);
    expect((await api.call("get_player_view", { path: { session_id: s.id } })).party_columns).toBe(3);
  }, 120_000);

  it("leaves hirelings behind when the characters travel to the next adventure", async () => {
    const { api } = await bootNodeEngine();
    const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: await premadeParty(api, SIX) } });
    await hireHands(api, s.id);
    for (const command_type of ["activate_quest", "complete_quest"]) await sendAsReferee(api, s.id, { command_type, quest_id: "the-idol", source: null } as unknown as AnyCommand);
    expect((await api.call("get_player_view", { path: { session_id: s.id } })).mode).toBe("victory");
    const { adventure, bx } = unpack(readFileSync(new URL("../src/game/adventures/blackspur.bxmod.json", import.meta.url), "utf8"));
    const next = await api.call("upload_adventure", { body: closeSetPieceCells(adventure, bx) as never, role: "referee" });
    const s2 = await carryParty(api, s.id, { id: next.id!, name: adventure.payload.name });
    const v: PlayerView = await api.call("get_player_view", { path: { session_id: s2.id } });
    expect(v.party.map((m) => m.name)).toEqual(SIX);
  }, 120_000);
});
