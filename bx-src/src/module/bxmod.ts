// `.bxmod` files (PLAN §2.2): one JSON bundle of the osrlib adventure document and BX's sidecar.
// A plain osrlib adventure document also imports; it plays with default presentation. Sidecars of
// installed modules are kept in the browser, keyed by adventure name, since bxapi stores only the
// adventure.
import type { AdventureDocument, BxApi } from "../engine/api";
import { ApiError } from "../engine/api";
import { type Catalogs, type Issue, SIDECAR_KIND, SIDECAR_VERSION, type Sidecar, validateSidecar } from "./sidecar";
import { closeSetPieceCells, reopenSetPieceCells } from "./setpiece-place";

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
 * (events, people, level dressing, set pieces, art, rumours, rules), copied, and pointed at the copy.
 */
export function copySidecar(original: Sidecar | null, name: string): Sidecar {
  return original ? { ...structuredClone(original), adventure: name } : emptySidecar(name);
}

/** A file's contents as a module: a .bxmod bundle, or a plain adventure document with no sidecar. */
export function unpack(text: string): { adventure: AdventureDocument; bx: Sidecar | null } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The file isn't JSON: neither a .bxmod nor an adventure document.");
  }
  const o = data as Partial<BxMod> & Partial<AdventureDocument>;
  if (o.kind === BXMOD_KIND) {
    if (o.format_version !== BXMOD_VERSION) throw new Error(`This .bxmod is format ${String(o.format_version)}; BX reads format ${BXMOD_VERSION}.`);
    if (!o.adventure || o.adventure.kind !== "adventure") throw new Error("The .bxmod has no adventure document.");
    return { adventure: o.adventure, bx: (o.bx as Sidecar | undefined) ?? null };
  }
  if (o.kind === "adventure" && o.payload) return { adventure: o as AdventureDocument, bx: null };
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
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Sidecar>;
  } catch {
    return {};
  }
}

export function storeSidecar(bx: Sidecar) {
  const all = shelf();
  all[bx.adventure] = bx;
  localStorage.setItem(KEY, JSON.stringify(all));
}

/** The sidecar for an adventure, by name, or null: it then plays with default presentation. */
export function sidecarFor(adventureName: string): Sidecar | null {
  return BUNDLED.get(adventureName) ?? (typeof localStorage === "undefined" ? null : (shelf()[adventureName] ?? null));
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
  return { items, monsters };
}

/**
 * Validate a module and install it: the adventure through bxapi (which checks it against osrlib),
 * the sidecar on the shelf. Errors in either stop the import; warnings come back with the result.
 * An adventure of the same name is replaced.
 */
export async function importModule(api: BxApi, text: string): Promise<ImportResult> {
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
  // Replace an installed adventure of the same name, so re-importing a fixed module works.
  const have = await api.call("list_adventures", { query: { limit: 200 } });
  for (const a of have.items) {
    if (a.name !== adventure.payload.name || a.builtin || !a.id) continue;
    try {
      await api.call("delete_adventure", { path: { adventure_id: a.id } });
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
    }
  }
  // osrlib plays it with each set piece's closed cells walled off (module/setpiece-place.ts).
  const info = await api.call("upload_adventure", { body: closeSetPieceCells(adventure, bx) as unknown as Record<string, unknown> });
  if (bx) storeSidecar(bx);
  return { adventureId: info.id ?? "", name: adventure.payload.name, issues, hasSidecar: !!bx };
}

/** An installed adventure and its sidecar as a .bxmod file's text. */
export async function exportModule(api: BxApi, adventureId: string): Promise<{ name: string; text: string }> {
  const played = (await api.call("get_adventure_document", { path: { adventure_id: adventureId } })) as unknown as AdventureDocument;
  const bx = sidecarFor(played.payload.name);
  // The author's map, without the walls osrlib plays round set pieces' closed cells.
  const mod = pack(reopenSetPieceCells(played, bx), bx);
  return { name: played.payload.name, text: `${JSON.stringify(mod, null, 2)}\n` };
}

export class ModuleError extends Error {
  constructor(readonly issues: Issue[]) {
    super(`The module has ${issues.length} problem${issues.length === 1 ? "" : "s"}: ${issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  }
}
