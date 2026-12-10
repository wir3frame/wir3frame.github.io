// The art browser (PLAN Phase 8): every drawing in BX's manifest by category, the SVGs the author
// imported (cleaned by the sanitizer before they're kept), and the module's art choices: how a
// monster family or an item is drawn, and the picture an area shows when the party walks in.
import { type Asset, assets } from "../art/manifest";
import { ITEM_IDS, itemIcon } from "../art/items";
import { FAMILIES, monsterIcon, monsterSmallpic } from "../art/monsters";
import { setModuleArt } from "../art/registry";
import { SvgRejected, cleanSvg } from "../art/sanitize";
import { h } from "../game/dom";
import { SCENES, SCENE_IDS } from "../art/scenes";
import { areaArtMarkup } from "../game/pictures";
import type { Sidecar } from "../module/sidecar";
import type { Ctx } from "./commands";
import { button, field, row, section, select } from "./form";
import { freshId } from "./model";

/** Hand the module's art to the drawers, so the editor's previews match the game. */
export function applyArt(b: Sidecar) {
  setModuleArt({ monsters: b.art?.monsters, items: b.art?.items, svgs: b.svgs });
}

const families = () => Object.keys(FAMILIES).sort();
const nice = (id: string) => id.replace(/_/g, " ");

function preview(markup: string, cls = "ed-preview"): HTMLElement {
  const el = h("div", { class: cls });
  el.innerHTML = markup;
  return el;
}

/** Set or clear one of the module's art choices. */
function setArt(ctx: Ctx, kind: "monsters" | "items" | "areas", key: string, ref: string | undefined) {
  ctx.change(() => {
    const b = ctx.bx();
    const art = (b.art ??= {});
    const map = (art[kind] ??= {});
    if (ref) map[key] = ref;
    else delete map[key];
    if (!Object.keys(map).length) delete art[kind];
    if (!Object.keys(art).length) delete b.art;
  });
}

const svgOptions = (b: Sidecar): [string, string][] => Object.keys(b.svgs ?? {}).map((id) => [`svg:${id}`, `imported: ${id}`]);

/** How a monster family is drawn: its own guess, another family's figure, or an imported picture. */
export function monsterArtPicker(ctx: Ctx, family: string): HTMLElement {
  const b = ctx.bx();
  const ref = b.art?.monsters?.[family] ?? "";
  return h(
    "div",
    { class: "ed-say" },
    preview(monsterSmallpic(family, "", 150, 112)),
    field(
      "Drawn as",
      select<string>([["", FAMILIES[family] ? `its own figure (${nice(family)})` : "BX's guess from its id"], ...families().filter((f) => f !== family).map((f) => [f, nice(f)] as [string, string]), ...svgOptions(b)], ref, (v) => setArt(ctx, "monsters", family, v || undefined)),
      `Every monster of family “${family}” in this module.`,
    ),
  );
}

/** How an item is drawn: BX's guess, another drawing, or an imported picture. */
export function itemArtPicker(ctx: Ctx, itemId: string): HTMLElement {
  const b = ctx.bx();
  const ref = b.art?.items?.[itemId] ?? "";
  return h(
    "div",
    { class: "ed-say" },
    preview(itemIcon(itemId, { size: 72 })),
    field("Drawn as", select<string>([["", "BX's guess from its id"], ...ITEM_IDS.map((i) => [i, nice(i)] as [string, string]), ...svgOptions(b)], ref, (v) => setArt(ctx, "items", itemId, v || undefined))),
  );
}

/** The picture an area shows: a scene, a monster, an item or an imported picture. */
export function areaArtPicker(ctx: Ctx, dungeon: string, level: number, areaId: string): HTMLElement {
  const b = ctx.bx();
  const key = `${dungeon}:${level}:${areaId}`;
  const ref = b.art?.areas?.[key] ?? "";
  const items = ITEM_IDS.map((i) => ({ id: i, name: nice(i) }));
  return h(
    "div",
    {},
    field(
      "Picture on entering",
      select<string>(
        [["", "none"], ...svgOptions(b), ...SCENE_IDS.map((id) => [`scene:${id}`, `scene: ${SCENES[id]!.name}`] as [string, string]), ...families().map((f) => [`monster:${f}`, `monster: ${nice(f)}`] as [string, string]), ...items.map((i) => [`item:${i.id}`, `item: ${i.name}`] as [string, string])],
        ref,
        (v) => setArt(ctx, "areas", key, v || undefined),
      ),
      "Shown in the scene panel while the party is in the area.",
    ),
    ref ? preview(areaArtMarkup(b, ref)) : null,
  );
}

let category = "";

/** Read an SVG file the author chose, clean it, and keep it. */
async function importSvg(ctx: Ctx, file: File) {
  if (file.size > 200_000) return ctx.status(`${file.name} is too big: pictures can be up to 200 KB.`, "bad");
  const source = await file.text();
  const b = ctx.bx();
  const base = file.name.replace(/\.svg$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "picture";
  const id = freshId(base, Object.keys(b.svgs ?? {}));
  let clean: string;
  try {
    clean = cleanSvg(source, `${id}-`);
  } catch (e) {
    return ctx.status(e instanceof SvgRejected ? `${file.name}: ${e.message}` : `${file.name} couldn't be read.`, "bad");
  }
  ctx.change(() => {
    b.svgs ??= {};
    b.svgs[id] = clean;
  });
  const tags = (m: string) => (m.match(/<[a-zA-Z]/g) ?? []).length;
  const handlers = (m: string) => (m.match(/\son[a-z]+\s*=/gi) ?? []).length;
  const removed = tags(source) > tags(clean) || handlers(source) > 0;
  ctx.status(`Imported ${file.name} as “${id}”${removed ? ". Parts that weren't safe drawing (scripts, handlers, links, outside images, HTML) were removed" : ""}.`, "ok");
}

function usesOf(b: Sidecar, id: string): string[] {
  const out: string[] = [];
  const ref = `svg:${id}`;
  for (const [k, v] of Object.entries(b.art?.monsters ?? {})) if (v === ref) out.push(`monster ${k}`);
  for (const [k, v] of Object.entries(b.art?.items ?? {})) if (v === ref) out.push(`item ${k}`);
  for (const [k, v] of Object.entries(b.art?.areas ?? {})) if (v === ref) out.push(`area ${k}`);
  for (const [k, n] of Object.entries(b.npcs ?? {})) if (n.portrait && "svg" in n.portrait && n.portrait.svg === id) out.push(`NPC ${k}`);
  const steps = JSON.stringify(b.events ?? []).split(`"svg":"${id}"`).length - 1;
  if (steps) out.push(`${steps} event picture${steps === 1 ? "" : "s"}`);
  return out;
}

function renameSvg(b: Sidecar, from: string, to: string) {
  const svgs = b.svgs!;
  svgs[to] = svgs[from]!;
  delete svgs[from];
  for (const map of [b.art?.monsters, b.art?.items, b.art?.areas]) for (const [k, v] of Object.entries(map ?? {})) if (v === `svg:${from}`) map![k] = `svg:${to}`;
  for (const n of Object.values(b.npcs ?? {})) if (n.portrait && "svg" in n.portrait && n.portrait.svg === from) n.portrait.svg = to;
  if (b.events) b.events = JSON.parse(JSON.stringify(b.events).split(`"svg":"${from}"`).join(`"svg":"${to}"`)) as typeof b.events;
}

export function artPage(ctx: Ctx): HTMLElement[] {
  const b = ctx.bx();
  const all = assets();
  const cats = [...new Set(all.map((a) => a.category))];
  if (!cats.includes(category)) category = cats[0] ?? "";
  const file = h("input", { type: "file", accept: ".svg,image/svg+xml", multiple: true, hidden: true }) as HTMLInputElement;
  file.addEventListener("change", async () => {
    for (const f of file.files ?? []) await importSvg(ctx, f);
  });
  const imported = Object.entries(b.svgs ?? {});
  const choices: [string, string, string][] = [
    ...Object.entries(b.art?.monsters ?? {}).map(([k, v]) => ["monsters", k, v] as [string, string, string]),
    ...Object.entries(b.art?.items ?? {}).map(([k, v]) => ["items", k, v] as [string, string, string]),
    ...Object.entries(b.art?.areas ?? {}).map(([k, v]) => ["areas", k, v] as [string, string, string]),
  ];
  const tile = (a: Asset) => h("figure", { class: "ed-tile", title: `${a.id}\n${a.source}` }, preview(a.render(), "ed-tile-art"), h("figcaption", { textContent: a.name }));
  return [
    h("h2", { textContent: "Art" }),
    section(
      `Imported pictures (${imported.length})`,
      true,
      h("p", { class: "dim small", textContent: "SVG files you add to this module. They're cleaned when imported: scripts, event handlers, links, outside images and fonts, and HTML are removed, and only drawing is kept." }),
      row(button("Import SVG…", () => file.click(), "primary small"), file),
      h(
        "div",
        { class: "ed-tiles" },
        ...imported.map(([id, markup]) => {
          const uses = usesOf(b, id);
          return h(
            "figure",
            { class: "ed-tile wide" },
            preview(markup, "ed-tile-art"),
            h("figcaption", {}, h("strong", { textContent: id }), h("small", { class: "dim", textContent: ` ${(markup.length / 1024).toFixed(1)} KB · ${uses.length ? uses.join(", ") : "not used yet"}` })),
            row(
              button("Rename", () => {
                const to = prompt("New id:", id)?.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
                if (!to || to === id) return;
                if (b.svgs?.[to]) return ctx.status(`There's already a picture “${to}”.`, "bad");
                ctx.change(() => renameSvg(b, id, to));
              }, "quiet small"),
              button("Delete", () => {
                if (uses.length && !confirm(`“${id}” is used by ${uses.join(", ")}. Delete it anyway?`)) return;
                ctx.change(() => {
                  delete b.svgs![id];
                  if (!Object.keys(b.svgs!).length) delete b.svgs;
                });
              }, "quiet small danger"),
            ),
          );
        }),
      ),
    ),
    section(
      `This module's art choices (${choices.length})`,
      choices.length > 0,
      h("p", { class: "dim small", textContent: "Set these on a monster or item in Databases, or on an area in the map's cell panel." }),
      ...choices.map(([kind, key, ref]) =>
        row(
          h("span", { class: "tag", textContent: kind.replace(/s$/, "") }),
          h("span", { textContent: key }),
          h("span", { class: "dim", textContent: `→ ${ref}` }),
          h("span", { class: "grow" }),
          button("✕", () => setArt(ctx, kind as "monsters", key, undefined), "quiet small"),
        ),
      ),
      field("Draw a monster family", select<string>([["", "pick a family…"], ...families().map((f) => [f, nice(f)] as [string, string])], "", (f) => f && setArt(ctx, "monsters", f, svgOptions(b)[0]?.[0] ?? families().find((x) => x !== f)))),
    ),
    section(
      "BX's drawings",
      true,
      h("p", { class: "dim small", textContent: "Everything BX draws, from the art manifest. Monster families and item drawings can stand in for your module's own monsters and items." }),
      row(field("Category", select<string>(cats, category, (c) => ((category = c), ctx.render()))), h("span", { class: "dim small", textContent: `${all.filter((a) => a.category === category).length} drawings` })),
      h("div", { class: "ed-tiles" }, ...all.filter((a) => a.category === category).map(tile)),
    ),
  ];
}

/** A small icon for list rows. */
export const monsterThumb = (family: string) => preview(monsterIcon(family, 28), "ed-thumb");
export const itemThumb = (id: string) => preview(itemIcon(id, { size: 28 }), "ed-thumb");
