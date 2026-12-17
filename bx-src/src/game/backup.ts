import { type AdventureDocument, type BxApi, type SaveInfo, parseJson, stringifyJson } from "../engine/api";
import { sidecarFor } from "../module/bxmod";
import { checkMaps, checkTree, cleanSidecar, MAX_DOCUMENT } from "../module/guard";
import { archive, edition } from "../module/revisions";
import { type Sidecar, validateSidecar } from "../module/sidecar";
import { isBundled } from "./setup";

export async function exportBackup(api: BxApi, save: SaveInfo) {
  const document = await api.call("get_save_document", { path: { save_id: save.id }, role: "referee" });
  const bx = isBundled(save.adventure_name) ? null :
    await edition(save.adventure_id ?? save.id, () => sidecarFor(save.adventure_name));
  return stringifyJson({ kind: "bx-backup", version: 1, label: save.label, document, bx });
}

/** Always create a new save. Never install an adventure or change the active party. */
export async function importBackup(api: BxApi, text: string) {
  if (new TextEncoder().encode(text).length > MAX_DOCUMENT * 2) throw new Error("Backup exceeds 16 MiB.");
  const raw = parseJson(text) as { kind: string; version?: number; document?: unknown; label?: string; bx?: Sidecar };
  checkTree(raw);
  const wrapped = raw?.kind === "bx-backup";
  if (wrapped && raw.version !== 1) throw new Error("Unknown backup version.");
  const doc = (wrapped ? raw.document : raw) as { kind: string; payload: { adventure: AdventureDocument["payload"] } };
  if (doc?.kind !== "save" || !doc.payload?.adventure) throw new Error("Choose a BX save backup.");
  const adventure = { kind: "adventure", payload: doc.payload.adventure } as AdventureDocument;
  checkMaps(adventure);
  // Sidecars are ordinary JSON, while engine documents can contain exact 64-bit integers.
  const bx = wrapped && raw.bx ? cleanSidecar(JSON.parse(stringifyJson(raw.bx))) : null;
  if (bx) {
    if (isBundled(adventure.payload.name)) throw new Error("Bundled artwork cannot be replaced.");
    const issue = validateSidecar(bx, adventure).find(i => i.level === "error");
    if (issue) throw new Error(issue.message);
  }
  const imported = await api.call("import_save", { body: doc, role: "referee" });
  const path = { save_id: imported.id };
  try {
    if (wrapped && !isBundled(imported.adventure_name)) await archive(imported.id, bx);
    if (wrapped && raw.label) return await api.call("relabel_save", { path, body: { label: raw.label } });
    return imported;
  } catch (err) {
    await api.call("delete_save", { path });
    throw err;
  }
}
