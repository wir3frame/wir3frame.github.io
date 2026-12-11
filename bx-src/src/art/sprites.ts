// The sprite sheet: one hidden <svg> of <symbol>s that the game's repeated art points at with <use>.
// A battle with twelve goblins draws the goblin once; each goblin is a one-element <use>. The art
// drawers stay as they are (the art kit and the manifest want standalone SVG): the game passes their
// markup through here where it draws.
//
// Each symbol gets its own ids. The drawers name gradients by family or class ("pc-fighter-skin"), so
// two fighters with different colours used to share ids, and the second drew with the first's colours.
// Markup is matched with its ids set aside, so copies that differ only by an id counter share a symbol.

const SHEET_ID = "bx-sprites";
const symbols = new Map<string, string>();
/** By the markup as given: the figure drawers cache their strings, so a battle's frames hit this. */
const seen = new Map<string, string>();
let sheet: SVGSVGElement | null = null;
let next = 0;

function sheetEl(): SVGSVGElement {
  if (sheet?.isConnected) return sheet;
  sheet = document.getElementById(SHEET_ID) as SVGSVGElement | null;
  if (!sheet) {
    sheet = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    sheet.id = SHEET_ID;
    sheet.setAttribute("aria-hidden", "true");
    // Not display:none: gradients in a hidden <svg> don't paint through <use> in every browser.
    sheet.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none");
    document.body.append(sheet);
  }
  return sheet;
}

/** The symbol's id for a piece of markup, adding it to the sheet the first time. */
function symbolFor(markup: string): string {
  if (sheet && !sheet.isConnected) {
    // Something replaced the page's body: start a new sheet.
    sheet = null;
    symbols.clear();
    seen.clear();
  }
  const known = seen.get(markup);
  if (known) return known;
  const ids = [...new Set(Array.from(markup.matchAll(/\bid="([^"]+)"/g), (m) => m[1]!))];
  const index = new Map(ids.map((id, i) => [id, i]));
  const mark = (id: string, whole: string, wrap: (n: string) => string) => (index.has(id) ? wrap(`\u0000${index.get(id)}`) : whole);
  const canon = markup
    .replace(/\bid="([^"]+)"/g, (m, id: string) => mark(id, m, (n) => `id="${n}"`))
    .replace(/url\(#([^)]+)\)/g, (m, id: string) => mark(id, m, (n) => `url(#${n})`))
    .replace(/href="#([^"]+)"/g, (m, id: string) => mark(id, m, (n) => `href="#${n}"`));
  let sym = symbols.get(canon);
  if (!sym) {
    sym = `bxs${next++}`;
    const own = canon.replace(/\u0000(\d+)/g, (_m, i: string) => `${sym}-${i}`);
    sheetEl().insertAdjacentHTML("beforeend", `<symbol id="${sym}" overflow="visible">${own}</symbol>`);
    symbols.set(canon, sym);
  }
  if (seen.size > 4000) seen.clear();
  seen.set(markup, sym);
  return sym;
}

/**
 * Markup to place inside an SVG (a figure, a token's icon), as a <use> of the sheet's copy. Drawn in
 * the same user space as the markup itself would be. Without a document (the Node tests) it's the
 * markup unchanged.
 */
export function spriteUse(markup: string): string {
  if (typeof document === "undefined") return markup;
  return `<use href="#${symbolFor(markup)}"/>`;
}

/**
 * A standalone <svg> (an item's icon in a list) as a small <svg> of the same size that uses the
 * sheet's copy. Its title stays on the outer <svg>, so it still shows as a tooltip.
 */
export function spriteSvg(markup: string): string {
  if (typeof document === "undefined") return markup;
  const root = /^\s*<svg\b([^>]*)>/.exec(markup);
  if (!root) return markup;
  const attr = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(root[1]!)?.[1];
  const w = attr("width");
  const h = attr("height");
  if (!w || !h || !/^[\d.]+$/.test(w) || !/^[\d.]+$/.test(h)) return markup;
  const title = /<title>[\s\S]*?<\/title>/.exec(markup)?.[0] ?? "";
  const body = title ? markup.replace(title, "") : markup;
  // The original root, now placed at the origin, is the symbol's content.
  const inner = body.replace(/^\s*<svg\b([^>]*)>/, (_m, a: string) => `<svg${a.replace(/\s(x|y|class|style|role|aria-[a-z]+)="[^"]*"/g, "")}>`);
  const keep = ["class", "style", "role", "aria-hidden", "aria-label"].map((n) => (attr(n) !== undefined ? ` ${n}="${attr(n)}"` : "")).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${keep}>${title}<use href="#${symbolFor(inner)}"/></svg>`;
}

/** How many symbols the sheet holds (for the debug console and tests). */
export function spriteCount(): number {
  return symbols.size;
}
