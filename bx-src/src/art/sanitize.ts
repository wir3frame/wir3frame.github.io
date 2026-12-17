// User SVGs imported in the editor (PLAN Phase 8): kept only after an allowlist pass, so a module
// can carry pictures but never scripts, event handlers, external loads or HTML. The pass is plain
// string work (no DOM), so it runs the same in the browser, in a worker and in Node tests. Element
// ids are prefixed, so two imported pictures (or a picture and the page) can't clash.

const ELEMENTS = new Set([
  "svg", "g", "defs", "symbol", "use", "title", "desc",
  "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan",
  "lineargradient", "radialgradient", "stop", "pattern", "clippath", "mask",
  "filter", "fegaussianblur", "feoffset", "feblend", "fecolormatrix", "femerge", "femergenode",
  "feflood", "fecomposite", "fedropshadow", "femorphology", "feturbulence", "fedisplacementmap",
]);

const ATTRS = new Set([
  "id", "viewbox", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry",
  "d", "points", "transform", "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity",
  "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit",
  "opacity", "clip-path", "clip-rule", "mask", "filter", "style", "href", "xlink:href",
  "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "spreadmethod", "fx", "fy", "fr",
  "patternunits", "patterncontentunits", "patterntransform", "maskunits", "maskcontentunits", "clippathunits",
  "preserveaspectratio", "font-family", "font-size", "font-weight", "font-style", "text-anchor",
  "dominant-baseline", "letter-spacing", "dx", "dy", "xmlns", "xmlns:xlink", "version",
  "stddeviation", "in", "in2", "result", "mode", "values", "type", "operator", "k1", "k2", "k3", "k4",
  "flood-color", "flood-opacity", "radius", "basefrequency", "numoctaves", "seed", "scale",
  "xchannelselector", "ychannelselector", "filterunits", "primitiveunits", "visibility", "display",
  "vector-effect", "paint-order", "color",
]);

/** The longest SVG a module may carry, in characters. */
export const MAX_SVG = 200_000;

export class SvgRejected extends Error {}

const escAttr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** A url(#…) or #… reference that stays inside the picture; anything else is dropped. */
function safeValue(name: string, value: string, prefix: string): string | null {
  const v = value.trim();
  if (/[\\{}@]|\/\*|\*\//.test(v)) return null;
  if (name === "style") {
    const styles: string[] = [];
    for (const declaration of v.split(";")) {
      const colon = declaration.indexOf(":");
      const property = declaration.slice(0, colon).trim().toLowerCase();
      if (colon < 1 || !ATTRS.has(property) || ["style", "id", "href", "xmlns"].includes(property)) continue;
      const safe = safeValue(property, declaration.slice(colon + 1), prefix);
      if (safe) styles.push(property + ": " + safe);
    }
    return styles.join("; ") || null;
  }
  if (/javascript:|data:|vbscript:|expression\s*\(|@import|<|behaviou?r\s*:/i.test(v)) return null;
  if (name === "href" || name === "xlink:href") return /^#[\w.-]+$/.test(v) ? `#${prefix}${v.slice(1)}` : null;
  if (name === "id") return /^[\w.-]+$/.test(v) ? `${prefix}${v}` : null;
  // url() must point at an id in this picture.
  let bad = false;
  const out = v.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (_m, _q, target: string) => {
    if (!/^#[\w.-]+$/.test(target)) bad = true;
    return `url(#${prefix}${target.slice(1)})`;
  });
  return bad || /url\s*\(/i.test(out.replace(/url\(#[\w.-]+\)/gi, "")) ? null : out;
}

/** Decode the few entities attribute values use, so checks see the real text. */
const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);?/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);?/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/**
 * Clean an SVG document. Returns the cleaned markup, starting with <svg>. Throws SvgRejected if
 * there is no <svg> root or it is too big. `prefix` should be unique per picture.
 */
export function sanitizeSvg(source: string, prefix: string): string {
  if (!/^[\w.-]*$/.test(prefix)) throw new SvgRejected("Invalid picture prefix.");
  if (source.length > MAX_SVG) throw new SvgRejected(`The picture is too big (over ${MAX_SVG / 1000} kB).`);
  // Comments, processing instructions, doctypes and CDATA go first.
  let s = source.replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[\s\S]*?>/gi, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  const start = s.search(/<svg[\s>]/i);
  if (start < 0) throw new SvgRejected("That file has no <svg> picture in it.");
  s = s.slice(start);
  const out: string[] = [];
  const stack: string[] = [];
  // Depth inside a dropped element: its whole subtree (text included) goes.
  let dropping = 0;
  const tag = /<(\/?)([a-zA-Z][\w:.-]*)((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|(<)/g;
  for (let m = tag.exec(s); m; m = tag.exec(s)) {
    const [, close, rawName, attrText, selfClose, text, stray] = m;
    if (stray) continue;
    if (text !== undefined) {
      if (!dropping && stack.length) out.push(text.replace(/</g, "&lt;"));
      continue;
    }
    const name = rawName!.toLowerCase();
    const allowed = ELEMENTS.has(name);
    if (close) {
      if (dropping) {
        dropping--;
        continue;
      }
      const i = stack.lastIndexOf(CAMEL[name] ?? name);
      if (i < 0) continue;
      while (stack.length > i) out.push(`</${stack.pop()}>`);
      if (!stack.length) break;
      continue;
    }
    if (dropping || !allowed) {
      if (!selfClose) dropping++;
      continue;
    }
    const attrs: string[] = [];
    const attr = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    for (let a = attr.exec(attrText ?? ""); a; a = attr.exec(attrText ?? "")) {
      const an = a[1]!.toLowerCase();
      if (!ATTRS.has(an) || an.startsWith("on")) continue;
      const value = safeValue(an, decode(a[2] ?? a[3] ?? a[4] ?? ""), prefix);
      if (value === null) continue;
      attrs.push(`${an === "xlink:href" ? "href" : an}="${escAttr(value)}"`);
    }
    // Keep the casing SVG expects for camel-case elements.
    const tagName = CAMEL[name] ?? name;
    if (selfClose) out.push(`<${tagName}${attrs.length ? " " + attrs.join(" ") : ""}/>`);
    else {
      out.push(`<${tagName}${attrs.length ? " " + attrs.join(" ") : ""}>`);
      stack.push(tagName);
    }
    if (!stack.length && selfClose && name === "svg") break;
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  const result = out.join("");
  if (!/^<svg[\s>]/.test(result)) throw new SvgRejected("That file has no <svg> picture in it.");
  return /\sxmlns=/.test(result.slice(0, result.indexOf(">"))) ? result : result.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
}

const CAMEL: Record<string, string> = Object.fromEntries(
  ["linearGradient", "radialGradient", "clipPath", "feGaussianBlur", "feOffset", "feBlend", "feColorMatrix", "feMerge", "feMergeNode", "feFlood", "feComposite", "feDropShadow", "feMorphology", "feTurbulence", "feDisplacementMap"].map((n) => [n.toLowerCase(), n]),
);

/** The attribute names above are matched lower-case; SVG wants these in camel case. */
export function fixAttrCase(markup: string): string {
  return markup.replace(/\s(viewbox|gradientunits|gradienttransform|spreadmethod|patternunits|patterncontentunits|patterntransform|maskunits|maskcontentunits|clippathunits|preserveaspectratio|stddeviation|basefrequency|numoctaves|xchannelselector|ychannelselector|filterunits|primitiveunits)=/g, (_m, n: string) => ` ${ATTR_CAMEL[n]}=`);
}

const ATTR_CAMEL: Record<string, string> = {
  viewbox: "viewBox",
  gradientunits: "gradientUnits",
  gradienttransform: "gradientTransform",
  spreadmethod: "spreadMethod",
  patternunits: "patternUnits",
  patterncontentunits: "patternContentUnits",
  patterntransform: "patternTransform",
  maskunits: "maskUnits",
  maskcontentunits: "maskContentUnits",
  clippathunits: "clipPathUnits",
  preserveaspectratio: "preserveAspectRatio",
  stddeviation: "stdDeviation",
  basefrequency: "baseFrequency",
  numoctaves: "numOctaves",
  xchannelselector: "xChannelSelector",
  ychannelselector: "yChannelSelector",
  filterunits: "filterUnits",
  primitiveunits: "primitiveUnits",
};

/** Clean an SVG and give its attributes their proper case: what the editor stores. */
export function cleanSvg(source: string, prefix: string): string {
  return fixAttrCase(sanitizeSvg(source, prefix));
}
