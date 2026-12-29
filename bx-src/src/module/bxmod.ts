import { archive, edition } from "./revisions";
// `.bxmod` files (PLAN §2.2): one JSON bundle of the osrlib adventure document and BX's sidecar.
// A plain osrlib adventure document also imports; it plays with default presentation. Sidecars of
// installed modules are kept in the browser, keyed by adventure name, since bxapi stores only the
// adventure.
import type { AdventureDocument, BxApi } from "../engine/api";
import { checkMaps, checkTree, cleanSidecar, MAX_DOCUMENT } from "./guard";
import { type Catalogs, type Issue, SIDECAR_KIND, SIDECAR_VERSION, type Sidecar, validateSidecar } from "./sidecar";
import { authored, playable } from "./seaworld";

export const BXMOD_KIND = "bxmod";
export const BXMOD_VERSION = 1;

export interface BxMod {
  kind: typeof BXMOD_KIND;
  format_version: number;
  adventure: AdventureDocument;
  bx: Sidecar;
}

export function pack(adventure: AdventureDocument, bx: Sidecar | null): BxMod {
  return { kind: BXMOD_KIND, format_version: BXMOD_VERSION, adventure, bx: bx ?? emptySidecar(adventure.payload.name) };
}

export function emptySidecar(adventure: string): Sidecar {
  return { kind: SIDECAR_KIND, schema_version: SIDECAR_VERSION, adventure, events: [] };
}

/**
 * The sidecar for a copy of an adventure saved under a new name: everything BX adds to the original
 * (events, people, level dressing, set pieces, art, rumours, hirelings, rules), copied, and pointed at the copy.
 */
export function copySidecar(original: Sidecar | null, name: string): Sidecar {
  return original ? { ...structuredClone(original), adventure: name } : emptySidecar(name);
}

/**
 * Before osrlib 2.36 the players read a custom monster's `intro`; now they read `player_intro`, and
 * `intro` is the referee's. Give an older document's monsters the text their authors wrote for players.
 */
export function describeMonsters(doc: AdventureDocument) {
  const [major = 0, minor = 0] = String(doc.engine_version ?? "").split(".").map(Number);
  if (major > 2 || (major === 2 && minor >= 36)) return;
  // The engine leaves an empty `player_intro` out of a document, so only a missing one is filled in.
  for (const m of doc.payload.monsters ?? []) if (m.intro && (m as { player_intro?: string }).player_intro === undefined) m.player_intro = m.intro;
}

/** A file's contents as a module: a .bxmod bundle, or a plain adventure document with no sidecar. */
export function unpack(text: string): { adventure: AdventureDocument; bx: Sidecar | null } {
  if (text.length > MAX_DOCUMENT || new TextEncoder().encode(text).length > MAX_DOCUMENT) throw new Error("Module exceeds 8 MiB.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The file isn't JSON: neither a .bxmod nor an adventure document.");
  }
  checkTree(data);
  const o = data as Partial<BxMod> & Partial<AdventureDocument>;
  if (o.kind === BXMOD_KIND) {
    if (o.format_version !== BXMOD_VERSION) throw new Error(`This .bxmod is format ${String(o.format_version)}; BX reads format ${BXMOD_VERSION}.`);
    if (!o.adventure || o.adventure.kind !== "adventure") throw new Error("The .bxmod has no adventure document.");
    checkMaps(o.adventure);
    describeMonsters(o.adventure);
    return { adventure: o.adventure, bx: o.bx ? cleanSidecar(o.bx) : null };
  }
  if (o.kind === "adventure" && o.payload) {
    checkMaps(o as AdventureDocument);
    describeMonsters(o as AdventureDocument);
    return { adventure: o as AdventureDocument, bx: null };
  }
  throw new Error("The file is neither a .bxmod nor an osrlib adventure document.");
}

// The browser's sidecar shelf ---------------------------------------------------------------------

const KEY = "bx.sidecars";
/** Sidecars that ship with BX, for its bundled modules. They win over stored ones of the same name. */
const BUNDLED = new Map<string, Sidecar>();

export function registerBundled(bx: Sidecar) {
  BUNDLED.set(bx.adventure, bx);
}

function shelf(): Record<string, Sidecar> {
  const parsed = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Cannot update damaged module storage.");
  return Object.assign(Object.create(null), parsed);
}

/** Archive module events and art by engine ID before changing the name-based legacy shelf. */
export async function archiveModule(id: string, name: string) {
  if (!BUNDLED.has(name)) await archive(id, shelf()[name] ?? null);
}

export function sidecarFor(name: string): Sidecar | null {
  const bundled = BUNDLED.get(name);
  if (bundled) return bundled;
  if (typeof localStorage === "undefined") return null;
  try {
    const bx = shelf()[name];
    return bx ? cleanSidecar(bx, true) : null;
  } catch (err) {
    console.warn("Cannot read module data. Original storage retained.", err);
    return null;
  }
}

// Import and export -------------------------------------------------------------------------------

export interface ImportResult {
  adventureId: string;
  name: string;
  issues: Issue[];
  hasSidecar: boolean;
}

/** The engine's catalogs of items and monsters, for checking ids. */
export async function catalogs(api: BxApi): Promise<Catalogs> {
  const items = new Set<string>();
  const monsters = new Set<string>();
  const magic = new Set<string>();
  for (let offset = 0; ; offset += 200) {
    const page = await api.call("list_equipment", { query: { limit: 200, offset } });
    for (const i of page.items) items.add(i.id);
    if (page.items.length < 200) break;
  }
  for (let offset = 0; ; offset += 200) {
    const page = await api.call("list_monsters", { query: { limit: 200, offset } });
    for (const m of page.items as { id: string }[]) monsters.add(m.id);
    if (page.items.length < 200) break;
  }
  for (let offset = 0; ; offset += 200) {
    const page = await api.call("list_magic_items", { query: { limit: 200, offset } });
    for (const i of page.items as { id: string }[]) magic.add(i.id);
    if (page.items.length < 200) break;
  }
  return { items, monsters, magic };
}

/**
 * Validate a module and install it: the adventure through bxapi (which checks it against osrlib),
 * the sidecar on the shelf. Errors in either stop the import; warnings come back with the result.
 * Replacement requires explicit approval. Keep only one installation in flight.
 */
let installing = false;

export async function importModule(api: BxApi, text: string, approve: (name: string) => boolean = () => false): Promise<ImportResult> {
  if (installing) throw new Error("Wait for the current adventure to finish installing.");
  installing = true;
  try {
    return await install(api, text, approve);
  } finally {
    installing = false;
  }
}

async function install(api: BxApi, text: string, approve: (name: string) => boolean): Promise<ImportResult> {
  const { adventure, bx } = unpack(text);
  const check = await api.call("validate_adventure", { body: adventure as unknown as Record<string, unknown> });
  const advIssues: Issue[] = [];
  const where = (path: (string | number)[]) => `adventure.${path.join(".")}`;
  if (!check.valid) {
    for (const e of check.errors) advIssues.push({ level: "error", path: where(e.loc), message: e.msg });
    if (!check.errors.length) advIssues.push({ level: "error", path: "adventure", message: check.detail });
  }
  for (const f of check.unknown_fields) advIssues.push({ level: "warning", path: where(f.path), message: "osrlib doesn't know this field and ignores it." });
  const issues = [...advIssues, ...(bx ? validateSidecar(bx, adventure, await catalogs(api)) : [])];
  const errors = issues.filter((i) => i.level === "error");
  if (errors.length) throw new ModuleError(errors);
  const name = adventure.payload.name;
  if (BUNDLED.has(name)) throw new Error("Choose a new name for a copy of a bundled adventure.");
  const previous: string[] = [];
  for (let offset = 0; ; offset += 200) {
    const have = await api.call("list_adventures", { query: { limit: 200, offset } });
    for (const a of have.items) {
      if (a.name !== name) continue;
      if (a.builtin) throw new Error("Cannot replace a built-in adventure.");
      if (a.id) previous.push(a.id);
    }
    if (have.items.length < 200) break;
  }
  if (previous.length && !approve(name)) throw new Error("Replacement cancelled. The installed adventure is unchanged.");
  const all = shelf();
  if (bx) all[name] = bx;
  else delete all[name];
  const updated = JSON.stringify(all);
  for (const id of previous) await archiveModule(id, name);
  // Stage a fresh engine record. Commit the shelf atomically before retiring old IDs.
  const info = await api.call("upload_adventure", { body: playable(adventure, bx) as unknown as Record<string, unknown> });
  if (!info.id) throw new Error("Missing adventure ID.");
  try {
    localStorage.setItem(KEY, updated);
  } catch (err) {
    if (!previous.includes(info.id)) await api.call("delete_adventure", { path: { adventure_id: info.id } });
    throw err;
  }
  for (const id of previous) {
    if (id === info.id) continue;
    try {
      await api.call("delete_adventure", { path: { adventure_id: id } });
    } catch {
      issues.push({ level: "warning", path: "installation", message: "A previous copy could not be retired." });
    }
  }
  return { adventureId: info.id ?? "", name: adventure.payload.name, issues, hasSidecar: !!bx };
}

/** An installed adventure and its sidecar as a .bxmod file's text. */
export async function exportModule(api: BxApi, adventureId: string): Promise<{ name: string; text: string }> {
  const played = (await api.call("get_adventure_document", { path: { adventure_id: adventureId } })) as unknown as AdventureDocument;
  const bx = await edition(adventureId, () => sidecarFor(played.payload.name));
  // The author's map, without the walls osrlib plays round set pieces' closed cells.
  const mod = pack(authored(played, bx), bx);
  return { name: played.payload.name, text: `${JSON.stringify(mod, null, 2)}\n` };
}

export class ModuleError extends Error {
  constructor(readonly issues: Issue[]) {
    super(`The module has ${issues.length} problem${issues.length === 1 ? "" : "s"}: ${issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  }
}
