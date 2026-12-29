// Sites (WILDERNESS-PLAN W6): what the sidecar remembers of a dungeon the site builder made, so that it can
// be built again, or taken away, without touching what the author added to it.

export const SITE_KINDS = ["dungeon", "ruin", "lair", "fort", "keep", "temple", "tower", "cave", "mine", "barrow", "shrine"] as const;
export type SiteKind = (typeof SITE_KINDS)[number];
export const SITE_SIZES = ["small", "middling", "large"] as const;
export type SiteSize = (typeof SITE_SIZES)[number];

export interface Site {
  kind: SiteKind;
  size: SiteSize;
  seed: number;
  /** The character levels it's meant for. */
  levels: [number, number];
  /** Who holds it: one of the builder's troupes. */
  holders: string;
  /** What the builder made outside the dungeon itself, to replace or take away with it. */
  built: {
    events: string[];
    /** The clue to the second way in, by its text. */
    rumours?: string[];
    /** The small dungeon that is the second way in. */
    back?: string;
    /** It drew the battlefield outside the door. */
    field?: true;
    description?: string;
  };
}

/** The flag a site sets when its last room is won. */
export const siteDone = (id: string) => `${id}.done`;
/** The flag that puts a site's second way in on the party's map. */
export const siteBack = (id: string) => `${id}.back`;

/** What's wrong with a site's entry: [path, message]. */
export function siteProblems(s: unknown, known: { dungeons: ReadonlySet<string> | null }): [string, string][] {
  const out: [string, string][] = [];
  if (typeof s !== "object" || s === null || Array.isArray(s)) return [["", "Must be an object."]];
  const x = s as Partial<Site>;
  if (!SITE_KINDS.includes(x.kind as SiteKind)) out.push(["kind", `No kind of site "${String(x.kind)}".`]);
  if (!SITE_SIZES.includes(x.size as SiteSize)) out.push(["size", `Must be one of ${SITE_SIZES.join(", ")}.`]);
  if (!Number.isInteger(x.seed)) out.push(["seed", "Must be a whole number."]);
  const l = x.levels;
  if (!Array.isArray(l) || l.length !== 2 || !l.every((n) => Number.isInteger(n) && n >= 1 && n <= 14) || l[0]! > l[1]!)
    out.push(["levels", "Must be the lowest and highest character level, 1 to 14."]);
  if (typeof x.built !== "object" || x.built === null || !Array.isArray(x.built.events)) out.push(["built", "Must list what the builder made."]);
  else if (x.built.back !== undefined && known.dungeons && !known.dungeons.has(x.built.back)) out.push(["built.back", `No dungeon "${x.built.back}".`]);
  return out;
}
