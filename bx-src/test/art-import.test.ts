// Phase 8: imported SVGs are cleaned before a module may carry them, and a module's art choices
// (custom pictures, monster and item drawings, area art, rumours) are checked like everything else.
import { describe, expect, it } from "vitest";
import { itemIcon } from "../src/art/items";
import { monsterIcon } from "../src/art/monsters";
import { setModuleArt } from "../src/art/registry";
import { SvgRejected, cleanSvg } from "../src/art/sanitize";
import { blankAdventure, newArea, payloadOf } from "../src/editor/model";
import { emptySidecar } from "../src/module/bxmod";
import { validateSidecar } from "../src/module/sidecar";

describe("the SVG sanitizer", () => {
  it("keeps drawing and drops scripts, handlers, HTML and outside loads", () => {
    const evil = `<?xml version="1.0"?><!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)">
      <script>if (a<b) alert(2)</script>
      <defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>
      <rect width="10" height="10" fill="url(#g)" onclick="x()" style="fill:url(https://evil/x)"/>
      <circle r="2" style="fill: url(#g)"/>
      <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">hi</div></foreignObject>
      <a href="javascript:alert(3)"><text>click</text></a>
      <use href="#g"/><use xlink:href="https://evil/sprite.svg#x"/>
      <image href="https://evil/track.png"/>
      <text x="1" y="5">Hello &amp; welcome</text>
    </svg>`;
    const out = cleanSvg(evil, "p-");
    expect(out).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 10 10">/);
    for (const bad of ["script", "onload", "onclick", "alert", "foreignObject", "javascript", "evil", "<image", "<a ", "<div"]) expect(out).not.toContain(bad);
    expect(out).toContain('<linearGradient id="p-g">');
    expect(out).toContain('fill="url(#p-g)"');
    expect(out).toContain('style="fill: url(#p-g)"');
    expect(out).toContain('<use href="#p-g"/>');
    // The rect's outside url() style is dropped; the rect stays.
    expect(out).toMatch(/<rect width="10" height="10" fill="url\(#p-g\)"\/>/);
    expect(out).toContain(">Hello &amp; welcome</text>");
    expect(out.endsWith("</svg>")).toBe(true);
  });

  it("refuses what isn't an SVG, or is too big", () => {
    expect(() => cleanSvg("<html><body>no</body></html>", "p-")).toThrow(SvgRejected);
    expect(() => cleanSvg(`<svg>${"x".repeat(210_000)}</svg>`, "p-")).toThrow(/too big/);
  });
});

describe("module art in the drawers", () => {
  it("draws a family as another family, or as an imported picture", () => {
    const svg = cleanSvg('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#0f0"/></svg>', "k-");
    setModuleArt({ monsters: { bog_thing: "svg:blob1", fen_hound: "wolf" }, items: { "silver-bell": "svg:blob1", "old-key": "dagger" }, svgs: { blob1: svg } });
    try {
      expect(monsterIcon("bog_thing")).toContain('fill="#0f0"');
      const ids = (svg: string) => svg.replace(/\bmi?-[a-z_]+-\d+/g, "id");
      expect(ids(monsterIcon("fen_hound"))).toBe(ids(monsterIcon("wolf")));
      expect(itemIcon("silver-bell")).toContain('fill="#0f0"');
      expect(itemIcon("old-key")).not.toBe(itemIcon("unknown-thing"));
    } finally {
      setModuleArt(null);
    }
    expect(monsterIcon("bog_thing")).not.toContain('fill="#0f0"');
  });
});

describe("the sidecar's art, pictures and rumours", () => {
  it("checks references to pictures, places and flags", () => {
    const doc = blankAdventure("Art");
    newArea(payloadOf(doc).dungeons[0]!.levels[0]!, "Hall", [[0, 0]]);
    const bx = emptySidecar("Art");
    bx.svgs = { ok: "<svg></svg>", bad: "<html></html>" };
    bx.npcs = { a: { name: "A", portrait: { svg: "missing" } } };
    bx.art = { monsters: { goblin: "svg:ok", orc: "svg:nope" }, areas: { "dungeon:1:hall": "monster:goblin", "dungeon:1:nowhere": "svg:ok", "dungeon:1:hall2": "wallset:x" } };
    bx.rumours = [{ text: "The miller hides gold.", flag: { key: "rumour.gold", value: true } }, { text: "" }];
    bx.events = [{ id: "e", trigger: { on: "flag", key: "rumour.gold" }, steps: [{ do: "text", text: "Gold!", pic: { svg: "ok" } }] }];
    const text = validateSidecar(bx, doc).map((i) => `${i.level} ${i.path}: ${i.message}`).join("\n");
    expect(text).toMatch(/svgs.bad: Must be an SVG/);
    expect(text).toMatch(/npcs.a.portrait: No imported picture "missing"/);
    expect(text).toMatch(/art.monsters.orc: No imported picture "nope"/);
    expect(text).not.toMatch(/art.monsters.goblin/);
    expect(text).toMatch(/art.areas.dungeon:1:nowhere: No area "nowhere"/);
    expect(text).toMatch(/art.areas.dungeon:1:hall2.*"monster:…", "item:…", "scene:…" or "svg:…"/);
    expect(text).toMatch(/rumours\[1\].text: A rumour needs text/);
    // The rumour sets the flag the event reads, so there's no warning about it.
    expect(text).not.toMatch(/rumour.gold/);
  });
});
