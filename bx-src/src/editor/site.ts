// The site builder's panel (WILDERNESS-PLAN W6), on a dungeon's own page: a kind, a size, a seed and who holds
// it, and one button that makes the whole place. Everything it makes is ordinary module data, changed on the
// level maps, the events page and the world map like anything drawn by hand.
import { sceneArt } from "../art/scenes";
import { h } from "../game/dom";
import type { DungeonSpec } from "../engine/bxapi";
import { SITE_KINDS, SITE_SIZES, type SiteKind, type SiteSize } from "../module/site";
import type { Ctx } from "./commands";
import { button, check, field, keyedSection, num, row, select } from "./form";
import { payloadOf } from "./model";
import { type SitePlan, buildSite, siteAt, suitedPlan, treasureFor } from "./site-generator";
import { KINDS, TROUPES, suitedKinds, troupesFor } from "./site-kinds";
import { foes, meet } from "./world";
import { backOf, zoneName } from "./world-model";

/** The builder's choices for each dungeon, until it's built. */
const plans = new Map<string, SitePlan>();
let plansOf: object | null = null;
let building = false;

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const span = ([a, b]: [number, number]) => (a === b ? `level ${a}` : `levels ${a} to ${b}`);

export function sitePanel(ctx: Ctx, d: DungeonSpec): HTMLElement {
  const [doc, bx] = [ctx.doc(), ctx.bx()];
  const p = payloadOf(doc);
  const owner = backOf(bx, d.id);
  if (owner) {
    const front = p.dungeons.find((x) => x.id === owner);
    return h(
      "div",
      { class: "ed-row" },
      h("p", { class: "dim small", textContent: `The hidden second way into ${front?.name ?? owner}. It's on the party's map once they hear of it, or come out by it.` }),
      button(`Open ${front?.name ?? owner}`, () => ctx.goTo(owner, front?.levels[0]?.number ?? 1), "quiet small"),
    );
  }
  if (plansOf !== ctx.project()) {
    plans.clear();
    plansOf = ctx.project();
  }
  const was = bx.sites?.[d.id];
  const { terrain, levels, zone } = siteAt(p, d.id);
  let plan = plans.get(d.id);
  if (!plan) plans.set(d.id, (plan = suitedPlan(doc, bx, d.id, 1 + Math.floor(Math.random() * 9999))));
  const it = plan;
  const kind = KINDS[it.kind];
  /** Change a choice, and make sure the holders still suit the rest. */
  const set = (next: Partial<SitePlan>) => {
    Object.assign(it, next);
    const can = troupesFor(it.kind, it.levels[0], terrain);
    if (!can.includes(it.holders)) it.holders = can[0] ?? it.holders;
    ctx.render();
  };
  const holders = troupesFor(it.kind, it.levels[0], terrain);
  const suited = suitedKinds(terrain);
  const drawn = !was && d.levels.some((l) => l.areas.length || Object.keys(l.edges).length);

  const build = async () => {
    if (building) return;
    if (
      was &&
      !confirm(`Build ${d.name} again? This replaces all its levels, with any changes made to them, and the events, clue and second way in that the builder made. Your own events and rumours stay.`)
    )
      return;
    if (drawn && !confirm(`${d.name} already has rooms drawn in it. Replace all its levels?`)) return;
    building = true;
    try {
      await meet(ctx, ["giant_rat", ...TROUPES[it.holders]!.folk]);
      const known = foes(ctx);
      ctx.change(() => {
        buildSite(doc, bx, d.id, structuredClone(it), known);
        delete it.rename;
      });
      const rooms = d.levels.reduce((n, l) => n + l.areas.length, 0);
      if (bx.sites?.[d.id]) ctx.status(`${d.name} is built: ${rooms} rooms on ${d.levels.length} level${d.levels.length === 1 ? "" : "s"}. Everything can be changed, and Undo takes it back.`, "ok");
    } finally {
      building = false;
    }
  };

  const plate = h("div", { class: "town-plate site-plate" });
  plate.innerHTML = sceneArt(kind.scene, 320, 240, kind.name);
  const zoneAbout = zone ? p.setting!.region.zones.find((z) => z.id === zone) : undefined;
  return keyedSection(
    "site-builder",
    was ? "Build it again" : "Build this site",
    !was,
    h("p", {
      class: "dim small",
      textContent:
        "Makes the floors, the rooms with what's in them, who holds the place, traps, treasure and the scene at the door. On a map it also makes the mark, the battlefield outside and a second way in.",
    }),
    field(
      "Kind",
      select<SiteKind>(
        [...SITE_KINDS].map((k) => [k, `${KINDS[k].name}${terrain && suited.includes(k) ? " · suits this land" : ""}`] as [SiteKind, string]),
        it.kind,
        (k) => set({ kind: k, back: KINDS[k].backWay && !!p.setting }),
      ),
      `${kind.about}.`,
    ),
    row(
      field(
        "Size",
        select<SiteSize>(
          SITE_SIZES.map((x) => [x, capital(x)] as [SiteSize, string]),
          it.size,
          (size) => set({ size }),
        ),
      ),
      field(
        "Seed",
        num(it.seed, (v) => set({ seed: v ?? 1 }), { min: 1, max: 9999 }),
      ),
      button("Another", () => set({ seed: 1 + Math.floor(Math.random() * 9999) }), "quiet small"),
    ),
    row(
      field(
        "Lowest level",
        num(it.levels[0], (v) => set({ levels: [v ?? 1, Math.max(v ?? 1, it.levels[1])] }), { min: 1, max: 14 }),
      ),
      field(
        "Highest level",
        num(it.levels[1], (v) => set({ levels: [Math.min(v ?? it.levels[0], it.levels[0]), v ?? it.levels[0]] }), { min: 1, max: 14 }),
      ),
      String(levels) !== String(it.levels) ? button(`Use ${zoneAbout ? `${zoneName(zoneAbout)}'s` : "the adventure's"} ${span(levels)}`, () => set({ levels: [...levels] }), "quiet small") : null,
    ),
    h("p", {
      class: "dim small",
      textContent: `The fights suit six characters of level ${it.levels[0]}. Treasure: about ${treasureFor(it.levels[0], it.size).toLocaleString("en")} gp in all, and two magic items.`,
    }),
    holders.length
      ? field(
          "Held by",
          select<string>(
            holders.map((x) => [x, TROUPES[x]!.name] as [string, string]),
            it.holders,
            (x) => set({ holders: x }),
          ),
        )
      : h("p", { class: "dim small", textContent: `Nobody suits a ${kind.name.toLowerCase()} for characters of level ${it.levels[0]}. Try another kind or level.` }),
    p.placement?.dungeons[d.id]
      ? check("A hidden second way in", !!it.back, (on) => set({ back: on }), "A drain on the same hex, that comes up inside. The nearest town on the same land has a rumour of it.")
      : p.setting
        ? h("p", { class: "dim small", textContent: "Put this dungeon on the world map first, and the builder can match it to the land and the zone." })
        : null,
    check("Give it a new name", !!it.rename, (on) => set({ rename: on || undefined }), "A dungeon called “New dungeon” is always named."),
    plate,
    holders.length ? row(button(`${was ? "Build again" : "Build"}: ${it.size} ${kind.name.toLowerCase()}`, () => void build(), "primary small")) : null,
  );
}
