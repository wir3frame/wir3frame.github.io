// A fixed party for the tests: premades from the sample party's pool (src/game/premades), imported
// with their stored scores, hit points and kit, so a test plays out the same way every run.
import type { BxApi } from "../src/engine/api";
import { importPremade, loadPool } from "../src/game/premades/pool";

/** The tests' usual three: a fighter, a cleric and a thief, as the debug console's quick party. */
export const QUICK = ["Brenna", "Tomas", "Wren"];

/** A full party of six, as the sample party's default classes: battles on the grid want the numbers. */
export const SIX = ["Brenna", "Durgin", "Tomas", "Wren", "Ilse", "Imra"];

/** Import these premades, by name, and return their ids in that order. */
export async function premadeParty(api: BxApi, names: string[] = QUICK): Promise<string[]> {
  const pool = await loadPool();
  const ids: string[] = [];
  for (const name of names) {
    const p = pool.find((x) => x.name === name);
    if (!p) throw new Error(`No premade called ${name}.`);
    ids.push(await importPremade(api, p));
  }
  return ids;
}
