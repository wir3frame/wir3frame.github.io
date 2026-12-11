// The art kit: every asset in the manifest draws, ids are unique, and public/art/manifest.json is
// in step with the code. Run with UPDATE_ART=1 to rewrite the file.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { assets, manifest } from "../src/art/manifest";
import { itemArtId } from "../src/art/items";
import { specFor } from "../src/art/monsters";

const FILE = fileURLToPath(new URL("../public/art/manifest.json", import.meta.url));

describe("art manifest", () => {
  it("lists every asset once, and each draws an <svg>", () => {
    const all = assets();
    expect(new Set(all.map((a) => a.id)).size).toBe(all.length);
    for (const a of all) {
      if (a.browser) continue;
      const out = a.render();
      expect(out.startsWith("<svg"), a.id).toBe(true);
      expect(out.includes("NaN") || out.includes("undefined"), a.id).toBe(false);
    }
  });

  it("covers the PCs, monsters, items, spell FX, wallsets and backdrops", () => {
    const cats = new Set(assets().map((a) => a.category));
    for (const c of ["pc portraits", "pc icons", "npc portraits", "monster icons", "monster sprites", "monster smallpics", "monster portraits", "items", "magic items", "spell fx", "scenes", "wallsets", "backdrops", "ui"]) expect(cats.has(c), c).toBe(true);
    expect(assets().filter((a) => a.category === "pc portraits")).toHaveLength(14);
    expect(assets().filter((a) => a.category === "wallsets")).toHaveLength(12);
    expect(assets().filter((a) => a.category === "wall looks")).toHaveLength(96);
    expect(assets().filter((a) => a.category === "iso ground")).toHaveLength(12);
  });

  it("matches public/art/manifest.json", () => {
    const want = `${JSON.stringify(manifest(), null, 2)}\n`;
    if (process.env.UPDATE_ART) writeFileSync(FILE, want);
    expect(readFileSync(FILE, "utf8")).toBe(want);
  });
});

describe("art lookups", () => {
  it("draws the Barrow's monsters and the jade idol with their own art", () => {
    for (const f of ["goblin", "skeleton", "giant_rat", "adventurer"]) expect(specFor(f)).toBeTruthy();
    expect(itemArtId("Jade idol")).toBe("idol");
    expect(itemArtId("jade-idol")).toBe("idol");
    expect(itemArtId("Potion of healing", "potion")).toBe("potion");
    expect(itemArtId("sword")).toBe("sword");
  });
});
