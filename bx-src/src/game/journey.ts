import type { BxApi } from "../engine/api";
import { sidecarFor } from "../module/bxmod";
import { rulesetFor } from "./tactical";

// The roster contains the original builds. Only the completed session has the
// final character sheets, including true item identities and unspent treasure.
export async function carryParty(api: BxApi, session_id: string, destination: { id: string; name: string }) {
  const source = await api.call("get_referee_view", { path: { session_id }, role: "referee" });
  if (source.mode !== "victory") throw new Error("Finish this adventure before travelling on.");
  if (source.adventure.name === destination.name) throw new Error("Choose a different adventure.");
  return api.call("create_session", {
    role: "referee",
    body: {
      adventure_id: destination.id,
      party_document: { kind: "party", schema_version: 1, engine_version: "2.33.0", payload: { characters: source.party.members } },
      ruleset: rulesetFor(sidecarFor(destination.name)?.ruleset),
    },
  });
}
