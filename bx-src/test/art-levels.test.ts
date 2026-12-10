// Phase 9's checkpoint for dungeon levels 1 to 3: every monster on those encounter tables has a
// figure of its own (not a guess), every spell of levels 1 to 3 has an effect and an emblem, and
// the magic items have their own icons, apart from the one-off wondrous items left to later phases.
import { beforeAll, describe, expect, it } from "vitest";
import { magicLook } from "../src/art/items";
import { FAMILIES, monsterPortrait, speaks } from "../src/art/monsters";
import { NPC_PRESETS, npcPresetPortrait } from "../src/art/npcs";
import { SPELL_EMBLEMS, SPELL_FX } from "../src/art/fx";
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

/** The one-off wondrous items whose own drawings wait for the level 4 to 6 art phase or later. */
const LATER = [
  "amulet_of_protection_against_scrying", "bag_of_devouring", "boots_of_speed", "boots_of_travelling_and_leaping", "broom_of_flying",
  "crystal_ball_with_clairaudience", "crystal_ball_with_esp", "displacer_cloak", "drums_of_panic", "efreeti_bottle",
  "elemental_summoning_device_air", "elemental_summoning_device_earth", "elemental_summoning_device_fire", "elemental_summoning_device_water",
  "flying_carpet", "girdle_of_giant_strength", "helm_of_alignment_changing", "helm_of_telepathy", "helm_of_teleportation",
  "horn_of_blasting", "mirror_of_life_trapping",
];

beforeAll(async () => {
  ({ api } = await bootNodeEngine());
}, 240000);

describe("art for dungeon levels 1 to 3", () => {
  it("draws every monster on the level 1 to 3 encounter tables with a figure of its own", async () => {
    const families = new Set<string>();
    for (const level_number of [1, 2, 3]) {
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
    expect(families.size).toBeGreaterThan(50);
    const missing = [...families].filter((f) => !FAMILIES[f]);
    expect(missing).toEqual([]);
    for (const f of families) if (speaks(f)) expect(monsterPortrait(f)).toContain("<svg");
  });

  it("gives every spell of levels 1 to 3 an effect and an emblem", async () => {
    const spells = await all<{ id: string; level: number }>("list_spells");
    const low = spells.filter((s) => s.level <= 3).map((s) => s.id.replace(/_(c|mu)$/, ""));
    expect(low.length).toBeGreaterThan(50);
    expect(low.filter((id) => !SPELL_FX[id])).toEqual([]);
    expect(low.filter((id) => !SPELL_EMBLEMS[id] || !EMBLEMS[SPELL_EMBLEMS[id]!])).toEqual([]);
  });

  it("gives magic items their own icons, all but the later phases' wondrous items", async () => {
    const items = await all<{ id: string }>("list_magic_items");
    const without = items.map((i) => i.id).filter((id) => !magicLook(id));
    expect(without.sort()).toEqual([...LATER].sort());
    for (const i of items) {
      const look = magicLook(i.id);
      if (look?.emblem) expect(EMBLEMS[look.emblem], i.id).toBeTruthy();
    }
  });
});

describe("wallsets and NPC portraits", () => {
  it("offers the temple, sewer, castle and crypt, laid out inside each wall", () => {
    for (const id of ["temple", "sewer", "castle", "crypt"]) {
      expect(WALLSET_IDS as readonly string[]).toContain(id);
      const ws = WALLSETS.find((w) => w.id === id)!;
      expect(ws).toBeTruthy();
      for (let seed = 1; seed < 40; seed++)
        for (const b of [...wallLayout(ws.style, seed), ...floorLayout(ws.style, seed)]) {
          expect(b.u0).toBeGreaterThanOrEqual(-0.001);
          expect(b.u1).toBeLessThanOrEqual(1.001);
          expect(b.v0).toBeGreaterThanOrEqual(-0.001);
          expect(b.v1).toBeLessThanOrEqual(1.001);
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
});
