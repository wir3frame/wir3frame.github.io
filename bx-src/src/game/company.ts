// Who's in the party: the players' characters, at most six, and the hirelings they pay, at most three
// for the whole party. The engine calls a hireling a retainer, and keeps their terms on the party.
import type { MemberView } from "../engine/bxapi";

export const MAX_CHARACTERS = 6;
export const MAX_HIRELINGS = 3;

type Members = { party: MemberView[] };
export const isHireling = (m: Pick<MemberView, "kind">) => m.kind === "retainer";
export const hirelings = (v: Members) => v.party.filter(isHireling);
export const characters = (v: Members) => v.party.filter((m) => !isHireling(m));
