import type { AdventureDocument } from "../engine/api";
import { cleanSvg } from "../art/sanitize";
import type { Sidecar } from "./sidecar";

export const MAX_DOCUMENT = 8 * 1024 * 1024;
export async function readDocument(file: File, limit = MAX_DOCUMENT) {
  if (file.size > limit) throw new Error(`This file exceeds the ${limit / 1048576} MiB import limit.`);
  return file.text();
}

// Bound work before recursive validators, map layout or persistent writes.
export function checkTree(root: unknown) {
  let remaining = 500_000;
  function visit(value: unknown, depth: number) {
    if (--remaining < 0 || depth > 64) throw new Error("Document is too complex or deeply nested.");
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Invalid number.");
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (["__proto__", "constructor", "prototype"].includes(key)) throw new Error("Reserved property name.");
        visit(child, depth + 1);
      }
    }
  }
  visit(root, 0);
}

export function checkMaps(doc: AdventureDocument) {
  let cells = 0;
  const dungeons = doc.payload?.dungeons;
  if (!Array.isArray(dungeons) || !dungeons.length || !doc.payload.name) throw new Error("Missing adventure name or dungeons.");
  for (const dungeon of dungeons) {
    if (!Array.isArray(dungeon.levels) || !dungeon.levels.length) throw new Error("Missing dungeon levels.");
    for (const l of dungeon.levels) {
      if (![l.width, l.height].every(n => Number.isSafeInteger(n) && n > 0 && n <= 512) ||
          (cells += l.width * l.height) > 524288) throw new Error("Dungeon map exceeds size limits.");
    }
  }
  checkWorld(doc.payload.setting);
}

/** The hex map within osrlib's own limits, so nothing walks an endless one before osrlib has checked it. */
function checkWorld(setting: AdventureDocument["payload"]["setting"]) {
  if (setting == null) return;
  const region = setting.region;
  if (!region || !Array.isArray(region.rows) || !region.rows.length || region.rows.length > 99 || region.rows.some((r) => typeof r !== "string" || !r.length || r.length > 99))
    throw new Error("The hex map must be 1 to 99 hexes each way.");
  if (!region.legend || typeof region.legend !== "object" || !Array.isArray(setting.towns)) throw new Error("The hex map is missing its legend or its towns.");
  const lists = [region.routes, region.places, region.zones, region.charted === "all" ? [] : region.charted];
  if (lists.some((l) => l != null && !Array.isArray(l)) || lists.some((l) => (l?.length ?? 0) > 9801) || (region.routes ?? []).reduce((n, r) => n + (r?.path?.length ?? 0), 0) > 29403)
    throw new Error("The hex map has too many routes, places or zones.");
}

// Both standalone and embedded art must pass the same allowlist. An existing
// project can still open with a rejected picture omitted from the working copy.
export function cleanSidecar(b: Sidecar, existing = false): Sidecar {
  if (typeof b !== "object" || Array.isArray(b)) throw new Error("Invalid module information.");
  const out = { ...b };
  if (b.svgs) {
    if (typeof b.svgs !== "object" || Array.isArray(b.svgs)) throw new Error("Invalid picture collection.");
    const pictures = Object.entries(b.svgs);
    if (!existing && (pictures.length > 256 || pictures.reduce((n, [,s]) => n + (s?.length ?? 0), 0) > 4_000_000))
      throw new Error("Too many imported pictures or too much SVG data.");
    out.svgs = Object.create(null) as Record<string, string>;
    for (const [id, svg] of pictures) {
      try {
        if (typeof svg !== "string") throw new Error("Expected SVG text.");
        out.svgs[id] = cleanSvg(svg, "");
      } catch (err) {
        if (!existing) throw err;
        console.warn("BX omitted an invalid picture", id);
      }
    }
  }
  if (b.npcs) {
    out.npcs = structuredClone(b.npcs);
    for (const npc of Object.values(out.npcs)) {
      const portrait = npc.portrait as Record<string, unknown> | undefined;
      if (!portrait) continue;
      for (const key of ["skin", "hair", "garb"]) {
        const colour = portrait[key];
        if (colour != null && (typeof colour !== "string" || !/^(?:#[a-f\d]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d.,% /+-]+\))$/i.test(colour)))
          delete portrait[key];
      }
    }
  }
  if (!existing) {
    if (b.events && (!Array.isArray(b.events) || b.events.length > 4096)) throw new Error("Invalid or oversized event list.");
    for (const field of [...Object.values(b.set_pieces ?? {}), ...Object.values(b.world?.battlefields ?? {})]) {
      if (!Array.isArray(field.rows) || field.rows.length > 256 || field.rows.some(r => typeof r !== "string" || r.length > 256))
        throw new Error("Invalid or oversized battlefield.");
    }
  }
  return out;
}
