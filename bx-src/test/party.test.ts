// BX keeps parties to six members: bxapi's own `party_invalid` refusal, at session creation and when a
// member joins later.
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/engine/api";
import { bootNodeEngine } from "./node-engine";

describe("the party limit", () => {
  it("refuses a seventh member with bxapi's party_invalid", async () => {
    const { api } = await bootNodeEngine();
    const ids: string[] = [];
    for (let i = 0; i < 7; i++) ids.push((await api.call("create_character", { body: { name: `Fighter ${i + 1}`, class_id: "fighter", alignment: "lawful", seed: i + 1 } })).id);

    const tooMany = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: ids } }).catch((e: unknown) => e);
    expect(tooMany).toBeInstanceOf(ApiError);
    expect((tooMany as ApiError).status).toBe(422);
    expect((tooMany as ApiError).problem.code).toBe("party_invalid");

    const six = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: ids.slice(0, 6) } });
    const join = await api.call("add_session_member", { path: { session_id: six.id }, body: { character_id: ids[6]! } }).catch((e: unknown) => e);
    expect(join).toBeInstanceOf(ApiError);
    expect((join as ApiError).problem.code).toBe("party_invalid");
  }, 120_000);
});
