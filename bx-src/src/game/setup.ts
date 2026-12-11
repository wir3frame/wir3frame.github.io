// What a new player needs on first visit: the sample adventures installed, and a sample party.
import type { BxApi } from "../engine/api";
import { registerBundled } from "../module/bxmod";
import type { Sidecar } from "../module/sidecar";
import sunstone from "./adventures/sunstone.bxmod.json";

/** The adventures BX ships, with their sidecars: just the Sunstone. Installed once, matched by name. */
const BUNDLED: { doc: { payload: { name: string } }; bx?: Sidecar }[] = [
  { doc: sunstone.adventure, bx: sunstone.bx as unknown as Sidecar },
];

/** Adventures earlier versions of BX installed on first boot and no longer ship: removed on boot. */
const RETIRED = new Set(["The Chapel Under the Hill", "The Bell of Greyfen"]);

/** Is this one of the adventures BX installs itself (so deleting it only lasts until the next boot)? */
export const isBundled = (name: string) => BUNDLED.some((b) => b.doc.payload.name === name);

export async function installBundledAdventures(api: BxApi) {
  for (const b of BUNDLED) if (b.bx) registerBundled(b.bx);
  const have = await api.call("list_adventures", { query: { limit: 200 } });
  for (const a of have.items) if (a.id && RETIRED.has(a.name)) await api.call("delete_adventure", { path: { adventure_id: a.id } });
  const names = new Set(have.items.map((a) => a.name));
  for (const { doc } of BUNDLED) {
    if (names.has(doc.payload.name)) continue;
    await api.call("upload_adventure", { body: doc as unknown as Record<string, unknown> });
  }
}

/** The sample party: premade first-level characters, one per class picked (src/game/premades). */
export { createSampleParty } from "./premades/pool";
