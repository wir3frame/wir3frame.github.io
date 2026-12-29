// What a new player needs on first visit: the sample adventures installed, and a sample party.
import type { BxApi } from "../engine/api";
import { importModule, registerBundled } from "../module/bxmod";
import type { Sidecar } from "../module/sidecar";
import type { AdventureDocument } from "../engine/bxapi";
import { playable } from "../module/seaworld";
import blackspur from "./adventures/blackspur.bxmod.json";
import postRoad from "./adventures/post-road.bxmod.json";
import lake from "./adventures/lake.bxmod.json";
import lowwater from "./adventures/lowwater.bxmod.json";
import honeycomb from "./adventures/honeycomb.bxmod.json";
import encore from "./adventures/encore.bxmod.json";
import longyear from "./adventures/longyear.bxmod.json";
import stormrent from "./adventures/stormrent.bxmod.json";
import wardstones from "./adventures/wardstones.bxmod.json";

/** Install the standalone expeditions in ascending order, alongside the campaign. */
const BUNDLED = [blackspur, lowwater, honeycomb, postRoad, lake, encore, stormrent, longyear, wardstones].map((module) => ({
  doc: module.adventure,
  bx: module.bx as unknown as Sidecar,
}));

/**
 * The world all of them are part of (adventures/cinder). It's as big as the rest together, so it comes in a
 * file of its own, once the page is up; its name and level are here for the screens that ask before then.
 */
const WORLD = { name: "The Road to Mount Cinder", level: 1 };
const loadWorld = async () => {
  const { default: module } = await import("./adventures/cinder.bxmod.json");
  return { doc: module.adventure as unknown as AdventureDocument, bx: module.bx as unknown as Sidecar };
};

/** Pin the world and then the campaign, regardless of when this browser installed them. */
export function adventureChoices<T extends { id?: string | null; name: string }>(all: T[], previous: string | null) {
  const first = [wardstones.adventure.payload.name, WORLD.name];
  const items = all
    .filter((a): a is T & { id: string } => !!a.id && !a.id.startsWith("builtin-"))
    .sort((a, b) => first.indexOf(b.name) - first.indexOf(a.name));
  return { items, pick: items.find((a) => a.id === previous) ?? items[0] };
}

/** Adventures earlier versions of BX installed on first boot and no longer ship: removed on boot. */
const RETIRED = new Set(["The Sunstone of Wickhollow", "The Chapel Under the Hill", "The Bell of Greyfen"]);

/** Is this one of the adventures BX installs itself (so deleting it only lasts until the next boot)? */
export const isBundled = (name: string) => name === WORLD.name || BUNDLED.some((b) => b.doc.payload.name === name);

export const recommendedLevel = (name: string) => name === WORLD.name ? WORLD.level : BUNDLED.find((b) => b.doc.payload.name === name)?.doc.payload.party.min_level ?? 1;

/** Where the digest of each bundled adventure BX installed is kept, by name. */
const DIGEST_KEY = (name: string) => `bx.bundled.${name}`;

/** A short digest of a document, to tell whether the bundled copy has changed since it was installed. */
function digest(doc: unknown): string {
  const text = JSON.stringify(doc);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${text.length.toString(36)}-${h.toString(36)}`;
}

/** Make the bundled adventures' sidecars known by name (bxmod's sidecarFor), without installing anything. The world's comes when it's installed. */
export function registerBundledSidecars() {
  for (const b of BUNDLED) if (b.bx) registerBundled(b.bx);
}

export async function installBundledAdventures(api: BxApi) {
  registerBundledSidecars();
  const world = await loadWorld();
  registerBundled(world.bx);
  const have = await api.call("list_adventures", { query: { limit: 200 } });
  for (const a of have.items) if (a.id && RETIRED.has(a.name)) await api.call("delete_adventure", { path: { adventure_id: a.id } });
  for (const b of [...BUNDLED, world]) {
    const name = b.doc.payload.name;
    // osrlib plays it with each set piece's closed cells walled off, and its harbours quiet (module/seaworld.ts).
    const doc = playable(b.doc as unknown as AdventureDocument, b.bx);
    const now = digest(doc);
    const installed = have.items.filter((a) => a.name === name && a.id);
    if (installed.length && localStorage.getItem(DIGEST_KEY(name)) === now) continue;
    // A newer copy ships (its maps redrawn, say): overwrite the old one.
    const info = await api.call("upload_adventure", { body: doc as unknown as Record<string, unknown> });
    if (!info.id) throw new Error("Missing bundled adventure ID.");
    for (const a of installed) if (a.id !== info.id) await api.call("delete_adventure", { path: { adventure_id: a.id! } });
    if (installed.some((a) => a.id === localStorage.getItem("bx.game.adventure")) && info.id) localStorage.setItem("bx.game.adventure", info.id);
    localStorage.setItem(DIGEST_KEY(name), now);
  }
}

/**
 * A world for trying out BX itself, installed only when the address asks for it (`?test=hexvale`).
 * It goes in as an imported module does, so it then stays until it's deleted. Returns its id when it did.
 */
export async function installTestWorld(api: BxApi, name: string | null): Promise<string | null> {
  if (name !== "hexvale") return null;
  const { default: module } = await import("./adventures/hexvale.bxmod.json");
  const text = JSON.stringify(module);
  const have = await api.call("list_adventures", { query: { limit: 200 } });
  const installed = have.items.find((a) => a.name === module.adventure.payload.name && a.id);
  if (installed && localStorage.getItem(DIGEST_KEY(installed.name)) === digest(module)) return installed.id;
  const { adventureId, name: title } = await importModule(api, text, () => true);
  localStorage.setItem(DIGEST_KEY(title), digest(module));
  return adventureId;
}

/** The sample party: premade characters, one per class picked (src/game/premades). */
export { createSampleParty } from "./premades/pool";
