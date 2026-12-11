// The checkpoint of the art phases by dungeon level (Phase 9 for levels 1 to 3, Phase 10 for 4 to
// 6): every monster on those levels' encounter tables has a figure of its own (not a guess), every
// spell of levels 1 to 6 has an effect and an emblem, and every magic item has an icon of its own.
// Phase 12 finishes the bestiary: every monster osrlib knows, wilderness and sea included.
import { beforeAll, describe, expect, it } from "vitest";
import { itemIcon, magicLook } from "../src/art/items";
import { FAMILIES, monsterPortrait, monsterSprite, speaks } from "../src/art/monsters";
import { NPC_PRESETS, npcPresetPortrait } from "../src/art/npcs";
import { SCENE_IDS, sceneArt } from "../src/art/scenes";
import { SPELL_EMBLEMS, SPELL_FX, spellIcon } from "../src/art/fx";
import { EMBLEMS } from "../src/art/emblems";
import { WALLSET_IDS, validateSidecar } from "../src/module/sidecar";
import { WALLSETS, floorLayout, wallLayout } from "../src/view3d/wallset";
import { bootNodeEngine } from "./node-engine";

type Api = Awaited<ReturnType<typeof bootNodeEngine>>["api"];
let api: Api;

async function all<T>(op: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = (await api.call(op as never, { query: { limit: 200, offset } } as never)) as { items: T[] };
    out.push(...page.items);
    if (page.items.length < 200) return out;
  }
}

/** The monster families (and disguises) on the encounter tables for some dungeon levels. */
async function familiesOn(levels: number[]): Promise<Set<string>> {
  const families = new Set<string>();
  for (const level_number of levels) {
    const table = (await api.call("get_encounter_table", { query: { level_number } })) as { rows: { entry: { kind: string; monster_ids?: string[] } }[] };
    for (const row of table.rows) {
      if (row.entry.kind !== "monster") continue;
      for (const id of row.entry.monster_ids ?? []) {
        const m = (await api.call("get_monster", { path: { monster_id: id } })) as { family_id: string; appears_as?: string | null };
        families.add(m.family_id);
        if (m.appears_as) families.add(m.appears_as);
      }
    }
  }
  return families;
}

beforeAll(async () => {
  ({ api } = await bootNodeEngine());
}, 240000);

describe("art for dungeon levels 1 to 6", () => {
  it("draws every monster on the level 1 to 3 encounter tables with a figure of its own", async () => {
    const families = await familiesOn([1, 2, 3]);
    expect(families.size).toBeGreaterThan(50);
    expect([...families].filter((f) => !FAMILIES[f])).toEqual([]);
    for (const f of families) if (speaks(f)) expect(monsterPortrait(f)).toContain("<svg");
  });

  it("draws every monster on the level 4 to 6 tables (osrlib's 4–5 and 6–7) with a figure of its own", async () => {
    const families = await familiesOn([4, 6]);
    expect(families.size).toBeGreaterThan(25);
    for (const f of ["white_dragon", "hydra", "minotaur", "troll", "mummy", "wraith", "spectre", "basilisk", "gorgon"]) expect(families.has(f), f).toBe(true);
    expect([...families].filter((f) => !FAMILIES[f])).toEqual([]);
    for (const f of families) {
      expect(monsterSprite(f).markup, f).not.toMatch(/NaN|undefined/);
      if (speaks(f)) expect(monsterPortrait(f)).toContain("<svg");
    }
  });

  it("gives every spell of levels 1 to 6 an effect and an emblem", async () => {
    const spells = await all<{ id: string; level: number }>("list_spells");
    const known = spells.filter((s) => s.level <= 6).map((s) => s.id.replace(/_(c|mu)$/, ""));
    expect(known.length).toBeGreaterThan(100);
    expect(known.filter((id) => !SPELL_FX[id])).toEqual([]);
    expect(known.filter((id) => !SPELL_EMBLEMS[id] || !EMBLEMS[SPELL_EMBLEMS[id]!])).toEqual([]);
    for (const id of known) expect(spellIcon(id), id).not.toMatch(/NaN|undefined/);
  });

  it("gives every magic item an icon of its own", async () => {
    const items = await all<{ id: string }>("list_magic_items");
    expect(items.map((i) => i.id).filter((id) => !magicLook(id))).toEqual([]);
    for (const i of items) {
      const look = magicLook(i.id)!;
      if (look.emblem) expect(EMBLEMS[look.emblem], i.id).toBeTruthy();
      expect(itemIcon(i.id, { magic: true }), i.id).not.toMatch(/NaN|undefined/);
    }
  });
});

describe("art for the whole bestiary (Phase 12)", () => {
  it("draws every monster osrlib knows, and its disguise, with a figure of its own", async () => {
    const monsters = await all<{ id: string }>("list_monsters");
    const families = new Set<string>();
    for (const { id } of monsters) {
      const m = (await api.call("get_monster", { path: { monster_id: id } })) as { family_id: string; appears_as?: string | null };
      families.add(m.family_id);
      if (m.appears_as) families.add(m.appears_as);
    }
    expect(families.size).toBeGreaterThan(200);
    expect([...families].filter((f) => !FAMILIES[f])).toEqual([]);
    for (const f of families) {
      expect(monsterSprite(f).markup, f).not.toMatch(/NaN|undefined/);
      if (speaks(f)) expect(monsterPortrait(f), f).not.toMatch(/NaN|undefined/);
    }
  });

  it("has no spells above 6th level to draw: osrlib's lists stop there", async () => {
    const spells = await all<{ level: number }>("list_spells");
    expect(Math.max(...spells.map((s) => s.level))).toBe(6);
  });
});

describe("wallsets and NPC portraits", () => {
  it("offers the temple, sewer, castle, crypt, ice and lava sets, laid out inside each wall", () => {
    for (const id of ["temple", "sewer", "castle", "crypt", "ice", "lava"]) {
      expect(WALLSET_IDS as readonly string[]).toContain(id);
      const ws = WALLSETS.find((w) => w.id === id)!;
      expect(ws).toBeTruthy();
      for (let seed = 1; seed < 40; seed++)
        for (const b of [...wallLayout(ws.style, seed), ...floorLayout(ws.style, seed)]) {
          expect(b.u0).toBeGreaterThanOrEqual(-0.001);
          expect(b.u1).toBeLessThanOrEqual(1.001);
          expect(b.v0).toBeGreaterThanOrEqual(-0.001);
          expect(b.v1).toBeLessThanOrEqual(1.001);
          for (const [pu, pv] of b.poly ?? []) {
            expect(pu, id).toBeGreaterThanOrEqual(-0.001);
            expect(pu, id).toBeLessThanOrEqual(1.001);
            expect(pv, id).toBeGreaterThanOrEqual(-0.001);
            expect(pv, id).toBeLessThanOrEqual(1.001);
          }
        }
    }
    expect(WALLSET_IDS.every((id) => WALLSETS.some((w) => w.id === id))).toBe(true);
  });

  it("draws every NPC preset, and a module may name one", () => {
    for (const id of Object.keys(NPC_PRESETS)) expect(npcPresetPortrait(id)).not.toMatch(/NaN|undefined/);
    const head = { kind: "bx-sidecar", schema_version: 1, adventure: "Test" };
    const ok = validateSidecar({ ...head, npcs: { inn: { name: "Mara", portrait: { preset: "innkeeper", garb: "#335577" } } } }, null);
    expect(ok.filter((i) => i.level === "error")).toEqual([]);
    const bad = validateSidecar({ ...head, npcs: { inn: { name: "Mara", portrait: { preset: "dragon_king" } } } }, null);
    expect(bad.some((i) => i.path === "npcs.inn.portrait")).toBe(true);
  });

  it("draws every event scene, and an event may show one", () => {
    expect(SCENE_IDS.length).toBeGreaterThanOrEqual(12);
    for (const id of SCENE_IDS) expect(sceneArt(id), id).not.toMatch(/NaN|undefined/);
    const head = { kind: "bx-sidecar", schema_version: 1, adventure: "Test" };
    const event = (pic: unknown) => ({ ...head, events: [{ id: "e1", trigger: { on: "start" }, steps: [{ do: "text", text: "Hello", pic }] }] });
    expect(validateSidecar(event({ scene: "tavern" }), null).filter((i) => i.level === "error")).toEqual([]);
    expect(validateSidecar(event({ scene: "moon_base" }), null).some((i) => i.level === "error" && /scene/.test(i.message))).toBe(true);
  });
});
