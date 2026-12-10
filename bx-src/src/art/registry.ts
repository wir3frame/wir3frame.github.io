// A module's own art choices (PLAN Phase 8), set when a game opens: which drawing stands for a
// monster family or an item, and the SVGs the author imported. The monster and item drawers ask
// here first, so the rest of the game needn't know modules exist.

export interface ModuleArt {
  /** By monster family (what the game draws by): a BX family name, or "svg:<id>". */
  monsters?: Record<string, string>;
  /** By item id: a BX item drawing id, or "svg:<id>". */
  items?: Record<string, string>;
  /** Imported, already sanitized SVGs, by id. */
  svgs?: Record<string, string>;
}

let art: ModuleArt = {};

export function setModuleArt(a: ModuleArt | null | undefined) {
  art = a ?? {};
}

export function customSvg(id: string): string | undefined {
  return art.svgs?.[id];
}

/** Resolve a reference: "svg:<id>" gives the markup; anything else is a drawing id. */
export function resolveRef(ref: string | undefined): { svg?: string; id?: string } {
  if (!ref) return {};
  if (ref.startsWith("svg:")) {
    const svg = customSvg(ref.slice(4));
    return svg ? { svg } : {};
  }
  return { id: ref };
}

export const monsterRef = (family: string) => resolveRef(art.monsters?.[family]);
export const itemRef = (id: string) => resolveRef(art.items?.[id.toLowerCase()] ?? art.items?.[id]);

/**
 * An imported SVG at a given size: the root's width and height are replaced, and it keeps its
 * aspect ratio inside the box. `extra` adds attributes to the root (x, y, class…).
 */
export function sizedSvg(markup: string, w: number, h: number, extra = ""): string {
  return markup.replace(/^<svg\b([^>]*)>/, (_m, attrs: string) => {
    const kept = attrs.replace(/\s(width|height|x|y|preserveAspectRatio)="[^"]*"/g, "");
    return `<svg${kept} width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"${extra ? " " + extra : ""}>`;
  });
}
