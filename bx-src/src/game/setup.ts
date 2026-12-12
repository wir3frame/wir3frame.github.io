// What a new player needs on first visit: the sample adventures installed, and a sample party.
import type { BxApi } from "../engine/api";
import { registerBundled } from "../module/bxmod";
import type { Sidecar } from "../module/sidecar";
import type { AdventureDocument } from "../engine/bxapi";
import { closeSetPieceCells } from "../module/setpiece-place";
import blackspur from "./adventures/blackspur.bxmod.json";
import sunstone from "./adventures/sunstone.bxmod.json";
import wardstones from "./adventures/wardstones.bxmod.json";

/** The adventures BX ships, with their sidecars: the Sunstone, Blackspur and the Wardstones. Installed once, matched by name. */
const BUNDLED: { doc: { payload: { name: string } }; bx?: Sidecar }[] = [
  { doc: sunstone.adventure, bx: sunstone.bx as unknown as Sidecar },
  { doc: blackspur.adventure, bx: blackspur.bx as unknown as Sidecar },
  { doc: wardstones.adventure, bx: wardstones.bx as unknown as Sidecar },
];

/** Adventures earlier versions of BX installed on first boot and no longer ship: removed on boot. */
const RETIRED = new Set(["The Chapel Under the Hill", "The Bell of Greyfen"]);

/** Is this one of the adventures BX installs itself (so deleting it only lasts until the next boot)? */
export const isBundled = (name: string) => BUNDLED.some((b) => b.doc.payload.name === name);

/** Where the digest of each bundled adventure BX installed is kept, by name. */
const DIGEST_KEY = (name: string) => `bx.bundled.${name}`;

/** A short digest of a document, to tell whether the bundled copy has changed since it was installed. */
function digest(doc: unknown): string {
  const text = JSON.stringify(doc);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${text.length.toString(36)}-${h.toString(36)}`;
}

/** Make the bundled adventures' sidecars known by name (bxmod's sidecarFor), without installing anything. */
export function registerBundledSidecars() {
  for (const b of BUNDLED) if (b.bx) registerBundled(b.bx);
}

export async function installBundledAdventures(api: BxApi) {
  registerBundledSidecars();
  const have = await api.call("list_adventures", { query: { limit: 200 } });
  for (const a of have.items) if (a.id && RETIRED.has(a.name)) await api.call("delete_adventure", { path: { adventure_id: a.id } });
  for (const b of BUNDLED) {
    const name = b.doc.payload.name;
    // osrlib plays it with each set piece's closed cells walled off (module/setpiece-place.ts).
    const doc = closeSetPieceCells(b.doc as unknown as AdventureDocument, b.bx);
    const now = digest(doc);
    const installed = have.items.filter((a) => a.name === name && a.id);
    if (installed.length && localStorage.getItem(DIGEST_KEY(name)) === now) continue;
    // A newer copy ships (its maps redrawn, say): overwrite the old one.
    for (const a of installed) await api.call("delete_adventure", { path: { adventure_id: a.id! } });
    const info = await api.call("upload_adventure", { body: doc as unknown as Record<string, unknown> });
    if (installed.some((a) => a.id === localStorage.getItem("bx.game.adventure")) && info.id) localStorage.setItem("bx.game.adventure", info.id);
    localStorage.setItem(DIGEST_KEY(name), now);
  }
}

/** The sample party: premade first-level characters, one per class picked (src/game/premades). */
export { createSampleParty } from "./premades/pool";
