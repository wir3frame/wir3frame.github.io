// Who's in the party: the players' characters, at most six, and the hirelings they pay, at most three
// for the whole party. The engine calls a hireling a retainer, and keeps their terms on the party.
import type { MemberView } from "../engine/bxapi";

export const MAX_CHARACTERS = 6;
export { MAX_HIRELINGS } from "../module/sidecar";

type Members = { party: MemberView[] };
/** What a member is, in a few words: "Fighter 2", or "Porter" for a hireling with no class. */
export const calling = (m: Pick<MemberView, "class_id" | "class_name" | "level">) => (m.class_id === "normal_human" ? "Porter" : `${m.class_name} ${m.level}`);
export const isHireling = (m: Pick<MemberView, "kind">) => m.kind === "retainer";
export const hirelings = (v: Members) => v.party.filter(isHireling);
export const characters = (v: Members) => v.party.filter((m) => !isHireling(m));
