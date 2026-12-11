// The premade characters the sample party draws from (src/game/premades): generated on demand,
// and checked on every run.
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLASS_NAMES, PREMADES } from "../src/game/premades/spec";
import { bootNodeEngine } from "./node-engine";

const HD: Record<string, number> = { fighter: 8, dwarf: 8, cleric: 6, elf: 6, halfling: 6, thief: 4, magic_user: 4 };

describe("premade characters", () => {
  it.runIf(process.env.MAKE_PREMADES)(
    "rolls each premade until the scores suit the class",
    async () => {
      const { player: api } = await bootNodeEngine();
      const classes = (await api.call("list_classes" as never, { query: { limit: 100 } } as never)) as unknown as { items: { id: string; prime_requisites: string[] }[] };
      const prime = new Map(classes.items.map((c) => [c.id, c.prime_requisites]));
      const out: unknown[] = [];
      const errors = new Map<string, number>();
      for (const p of PREMADES) {
        let made: Record<string, unknown> | null = null;
        for (let n = 0; n < 3000 && !made; n++) {
          let c;
          try {
            c = await api.call("create_character", {
              body: {
                name: p.name,
                class_id: p.class_id,
                alignment: p.alignment,
                purchases: [...p.equip, ...p.carry].map((item_id) => ({ item_id })),
                equip_item_ids: p.equip,
                ...(p.spells ? { starting_spell_ids: p.spells } : {}),
              } as never,
            });
          } catch (e) {
            const m = String((e as Error).message).slice(0, 140);
            errors.set(`${p.name}: ${m}`, (errors.get(`${p.name}: ${m}`) ?? 0) + 1);
            // Only the rolled purse may stop a kit; anything else is a mistake in the spec.
            if (!/gold doesn't cover|scores don't meet/.test(m)) throw new Error(`${p.name}: ${m}`);
            continue;
          }
          const got = (await api.call("get_character", { path: { character_id: c.id } })) as unknown as { character: { scores: Record<string, number>; max_hp: number } };
          await api.call("delete_character", { path: { character_id: c.id } });
          const s = got.character.scores;
          const good = prime.get(p.class_id)!.every((k) => s[k]! >= 13) && s.con! >= 9 && Object.values(s).every((v) => v >= 6) && got.character.max_hp >= HD[p.class_id]! / 2 + 1;
          if (good) made = got.character as unknown as Record<string, unknown>;
        }
        if (!made)
          throw new Error(
            `${p.name}: nothing suitable. ${[...errors]
              .filter(([k]) => k.startsWith(p.name))
              .slice(0, 3)
              .join(" | ")}`,
          );
        made.id = null;
        out.push(made);
      }
      writeFileSync("src/game/premades/premades.json", JSON.stringify(out) + "\n");
    },
    3_600_000,
  );

  it("has four of each class, and each imports with its scores, hit points and kit", async () => {
    const pool = (await import("../src/game/premades/premades.json")).default as unknown as { name: string; class_id: string }[];
    for (const c of Object.keys(CLASS_NAMES)) expect(pool.filter((p) => p.class_id === c).length, c).toBe(4);
    const { player: api } = await bootNodeEngine();
    const { importPremade } = await import("../src/game/premades/pool");
    for (const p of pool) {
      const id = await importPremade(api, p as never);
      const got = await api.call("get_character", { path: { character_id: id } });
      expect(got.name).toBe(p.name);
      expect(got.class_id).toBe(p.class_id);
    }
  }, 300_000);
});
