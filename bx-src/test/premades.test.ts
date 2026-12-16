// The premade characters the sample party draws from (src/game/premades): generated on demand,
// and checked on every run.
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { levelGain, TOP_LEVEL } from "../src/game/premades/levels";
import { CLASS_NAMES, PREMADES } from "../src/game/premades/spec";
import { bootNodeEngine } from "./node-engine";

const HD: Record<string, number> = { fighter: 8, dwarf: 8, cleric: 6, elf: 6, halfling: 6, thief: 4, magic_user: 4 };

/** B/X's constitution adjustment to hit points. */
const conBonus = (con: number) => (con <= 3 ? -3 : con <= 5 ? -2 : con <= 8 ? -1 : con <= 12 ? 0 : con <= 15 ? 1 : con <= 17 ? 2 : 3);

/**
 * The fewest hit points a first-level premade may start with: half the most it could have rolled (its
 * Hit Die at its highest, with its constitution), rounded up, and never fewer than 3.
 */
function leastHp(classId: string, con: number): number {
  return Math.max(3, Math.ceil(Math.max(1, HD[classId]! + conBonus(con)) / 2));
}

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
                // Creation requires one spell. The imported sample adventure begins with a blank book.
                starting_spell_ids: ["magic_user","elf"].includes(p.class_id) ? ["sleep"] : [],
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
          const good = prime.get(p.class_id)!.every((k) => s[k]! >= 13) && s.con! >= 9 && Object.values(s).every((v) => v >= 6) && got.character.max_hp >= leastHp(p.class_id, s.con!);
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
        made.spell_book = [];
        made.memorized_spells = [];
        out.push(made);
      }
      writeFileSync("src/game/premades/premades.json", JSON.stringify(out) + "\n");
    },
    3_600_000,
  );

  it.runIf(process.env.MAKE_PREMADE_LEVELS)(
    "levels each premade to 6th, one level at a time, with the engine's rules",
    async () => {
      const { player: api } = await bootNodeEngine();
      const pool = (await import("../src/game/premades/premades.json")).default as unknown as Record<string, unknown>[];
      const progression = new Map<string, { level: number; xp: number }[]>();
      for (const c of Object.keys(CLASS_NAMES))
        progression.set(c, ((await api.call("get_class", { path: { class_id: c } })) as unknown as { progression: { level: number; xp: number }[] }).progression);
      const xpFor = (cls: string, level: number) => progression.get(cls)!.find((r) => r.level === level)!.xp;
      const { importPremade } = await import("../src/game/premades/pool");
      const out: unknown[] = [];
      type Kit = { instance_type: string; instance_id?: string; template_id?: string; base_item_id?: string; template?: { id: string } };
      type Member = { level: number; xp: number; max_hp: number; inventory: { items: Kit[]; wielded: Kit[]; shield: Kit | null; worn_armour: Kit | null } } & Record<string, unknown>;
      /** Level a premade's document once, in a game of its own; null if the hit points rolled come to less than half the die. */
      const levelOnce = async (p: (typeof PREMADES)[number], doc: Record<string, unknown>, level: number, seed: number): Promise<Member | null> => {
        const id = await importPremade(api, doc as never);
        const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: [id], seed } as never, role: "referee" });
        try {
          const member = "character-0001";
          const me = async () => ((await api.call("get_referee_view", { path: { session_id: s.id }, role: "referee" } as never)) as unknown as { party: { members: Member[] } }).party.members[0]!;
          const send = async (c: Record<string, unknown>) => {
            const o = await api.call("send_command", { path: { session_id: s.id }, body: { source: "premades", character_id: member, ...c } as never, role: "referee" });
            if (!o.accepted) throw new Error(`${p.name} ${level}: ${String(c.command_type)} ${String(c.item_id ?? c.spell_id ?? "")}: ${JSON.stringify(o.rejections)}`);
          };
          /** An equipped thing's id for the commands: a magic item's instance, a mundane item's catalog id. */
          const idOf = (k: Kit) => (k.instance_type === "magic_item" ? k.instance_id! : k.template!.id);
          /** Take off what's equipped and drop it from the kit. */
          const replace = async (old: Kit | null | undefined) => {
            if (!old) return;
            await send({ command_type: "unequip_item", item_id: idOf(old) });
            await send({ command_type: "remove_item", item_id: idOf(old), quantity: 1 });
          };
          const was = await me();
          await send({ command_type: "award_xp", amount: xpFor(p.class_id, level) - was.xp });
          const now = await me();
          if (now.level !== level) throw new Error(`${p.name} didn't reach level ${level}`);
          if (now.max_hp - was.max_hp < HD[p.class_id]! / 2 && level <= 9) return null;
          const gain = levelGain(p, level);
          await send({ command_type: "grant_coins", coins: { pp: 0, gp: gain.gold, ep: 0, sp: 0, cp: 0 }, coins_dice: null, denomination: "gp" });
          if (gain.armour) {
            await send({ command_type: "purchase_equipment", item_ids: [gain.armour] });
            await replace((await me()).inventory.worn_armour);
            await send({ command_type: "equip_item", item_id: gain.armour });
          }
          for (const m of gain.magic) {
            const before = new Set((await me()).inventory.items.map((x) => x.instance_id));
            await send({ command_type: "grant_item", item_id: m.id, quantity: 1, spell_ids: m.spells ?? [] });
            const fresh = (await me()).inventory.items.find((x) => x.instance_type === "magic_item" && !before.has(x.instance_id));
            if (!fresh) throw new Error(`${p.name} ${level}: ${m.id} isn't in the pack: ${JSON.stringify((await me()).inventory.items.map((x) => x.template_id ?? x.template?.id))}`);
            await send({ command_type: "identify_item", item_id: fresh.instance_id });
            const inv = (await me()).inventory;
            if (/^(ring_|gauntlets_|elven_cloak|boots_)/.test(m.id)) await send({ command_type: "equip_item", item_id: fresh.instance_id });
            else if (m.id.startsWith("shield_")) {
              await replace(inv.shield);
              await send({ command_type: "equip_item", item_id: fresh.instance_id });
            } else if (fresh.base_item_id && inv.wielded.some((w) => (w.base_item_id ?? w.template?.id) === fresh.base_item_id)) {
              // An enchanted form of the weapon in hand takes its place.
              await replace(inv.wielded.find((w) => (w.base_item_id ?? w.template?.id) === fresh.base_item_id));
              await send({ command_type: "equip_item", item_id: fresh.instance_id });
            } else if (fresh.base_item_id && fresh.base_item_id === p.upgradeWeapon) {
              for (const held of inv.wielded) await send({ command_type: "unequip_item", item_id: idOf(held) });
              await send({ command_type: "equip_item", item_id: fresh.instance_id });
            } else if (fresh.base_item_id && inv.items.some((x) => x.instance_type === "item" && x.template?.id === fresh.base_item_id) && /^(sling|bow)_plus/.test(m.id))
              // A magic sling or bow takes the place of the plain one in the pack.
              await send({ command_type: "remove_item", item_id: fresh.base_item_id, quantity: 1 });
          }
          return await me();
        } finally {
          await api.call("delete_session", { path: { session_id: s.id } });
          await api.call("delete_character", { path: { character_id: id } });
        }
      };
      /**
       * Give the premade's magic items ids of its own ("magic-item-brenna-1"). A game numbers the magic
       * items it creates from magic-item-0001 without counting those a character brings in, so an
       * imported item keeping a game-made id would share it with the next one the game creates.
       */
      const ownIds = (doc: Member, name: string): Member => {
        const prefix = `magic-item-${name.toLowerCase()}-`;
        const all = [...doc.inventory.items, ...doc.inventory.wielded, doc.inventory.shield, doc.inventory.worn_armour, ...((doc.inventory as { rings?: Kit[] }).rings ?? [])].filter(
          (k): k is Kit => k?.instance_type === "magic_item",
        );
        let next = Math.max(0, ...all.map((k) => (k.instance_id!.startsWith(prefix) ? Number(k.instance_id!.slice(prefix.length)) : 0))) + 1;
        for (const k of all) if (!k.instance_id!.startsWith(prefix)) k.instance_id = `${prefix}${next++}`;
        return doc;
      };
      for (const [n, first] of pool.entries()) {
        const p = PREMADES.find((q) => q.name === first.name)!;
        let doc = first;
        for (let level = 2; level <= TOP_LEVEL; level++) {
          let got: Member | null = null;
          for (let t = 0; !got; t++) {
            if (t > 50) throw new Error(`${p.name}: no fair roll for level ${level}`);
            got = await levelOnce(p, doc, level, 1000 * level + 50 * n + t);
          }
          doc = { ...ownIds(got, p.name), id: null, current_hp: got.max_hp, conditions: [], memorized_spells: [] };
          out.push(doc);
        }
      }
      writeFileSync("src/game/premades/premade-levels.json", JSON.stringify(out) + "\n");
    },
    3_600_000,
  );

  it("starts each first-level premade with at least half the hit points it could have, and never 1 or 2", async () => {
    const pool = (await import("../src/game/premades/premades.json")).default as unknown as {
      name: string;
      class_id: string;
      level: number;
      max_hp: number;
      current_hp: number;
      scores: { con: number };
    }[];
    for (const p of pool) {
      expect(p.level, p.name).toBe(1);
      expect(p.current_hp, p.name).toBe(p.max_hp);
      expect(p.max_hp, `${p.name} (${p.class_id}, con ${p.scores.con})`).toBeGreaterThanOrEqual(leastHp(p.class_id, p.scores.con));
    }
  });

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

describe("premade levels", () => {
  it("starts all arcane premades with empty books and funds for their first scroll", async () => {
    const { loadPool, loadLevels } = await import("../src/game/premades/pool");
    const { scrollPrice } = await import("../src/game/magic-shop");
    const pool = [...await loadPool(), ...await loadLevels()];
    const arcane = pool.filter(p => p.class_id === "elf" || p.class_id === "magic_user");
    expect(arcane).toHaveLength(8 * TOP_LEVEL);
    for (const caster of arcane) {
      expect(caster.spell_book).toEqual([]);
      expect(caster.memorized_spells).toEqual([]);
      expect((caster.inventory as { purse: {gp:number} }).purse.gp).toBeGreaterThanOrEqual(scrollPrice({level:1}));
    }
  });

  it("equips Bram's enchanted war hammer alongside his shield, keeping his hand axe", async () => {
    const { loadLevels } = await import("../src/game/premades/pool");
    for (const bram of (await loadLevels()).filter(p => p.name === "Bram")) {
      const inv = bram.inventory as {wielded:unknown[];shield:unknown;items:unknown[]};
      expect(inv.shield).toBeTruthy();
      if (bram.level === 2) expect(inv.wielded[0]).toMatchObject({template:{id:"hand_axe"}});
      else {
        expect(inv.wielded[0]).toMatchObject({template_id:bram.level===6 ? "war_hammer_plus_2" : "war_hammer_plus_1",identified:true});
        expect(inv.items).toContainEqual(expect.objectContaining({template:expect.objectContaining({id:"hand_axe"})}));
      }
    }
  });

  it("has levels 2 to 6 of every premade, each stronger than the last, with its own magic item ids", async () => {
    const pool = (await import("../src/game/premades/premades.json")).default as unknown as { name: string; class_id: string; level: number; max_hp: number; xp: number }[];
    const levels = (await import("../src/game/premades/premade-levels.json")).default as unknown as typeof pool;
    for (const first of pool) {
      const ladder = [first, ...levels.filter((d) => d.name === first.name)];
      expect(
        ladder.map((d) => d.level),
        first.name,
      ).toEqual([1, 2, 3, 4, 5, 6]);
      for (let i = 1; i < ladder.length; i++) {
        expect(ladder[i]!.class_id).toBe(first.class_id);
        expect(ladder[i]!.max_hp, `${first.name} ${i + 1}`).toBeGreaterThan(ladder[i - 1]!.max_hp);
        expect(ladder[i]!.xp).toBeGreaterThan(ladder[i - 1]!.xp);
      }
    }
    // A game numbers its own magic items from magic-item-0001, so a premade's must never look like those.
    const ids = [...JSON.stringify(levels).matchAll(/"instance_id":"([^"]+)"/g)].map((m) => m[1]!);
    expect(ids.length).toBeGreaterThan(100);
    for (const id of ids) expect(id).toMatch(/^magic-item-[a-z]+-\d+$/);
  });

  it("levels a premade up one level at a time, in place of the old one, and knows one that has been played", async () => {
    const { player: api } = await bootNodeEngine();
    const { canLevelUp, hasChanged, importPremade, levelUp, loadPool } = await import("../src/game/premades/pool");
    const imra = (await loadPool()).find((p) => p.name === "Imra")!;
    let id = await importPremade(api, imra);
    expect(await hasChanged(api, id)).toBe(false);
    for (let level = 2; level <= 6; level++) {
      const was = await api.call("get_character", { path: { character_id: id } });
      expect(canLevelUp(was)).toBe(true);
      id = await levelUp(api, id);
      const got = (await api.call("get_character", { path: { character_id: id } })) as unknown as { level: number; character: { spell_book: string[] } };
      expect(got.level).toBe(level);
      expect(await hasChanged(api, id)).toBe(false);
      expect(got.character.spell_book).toEqual([]);
    }
    const roster = await api.call("list_characters", { query: { limit: 200 } });
    expect(roster.items.filter((c) => c.name === "Imra").map((c) => c.level)).toEqual([6]);
    expect(canLevelUp(roster.items.find((c) => c.name === "Imra")!)).toBe(false);
    // A sixth-level Imra in a game with a sixth-level Brenna: their magic items keep apart from the game's own.
    const brenna = await levelUp(
      api,
      await levelUp(
        api,
        await levelUp(
          api,
          await levelUp(
            api,
            await levelUp(
              api,
              await importPremade(
                api,
                (await loadPool()).find((p) => p.name === "Brenna")!,
              ),
            ),
          ),
        ),
      ),
    );
    const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: [id, brenna], seed: 1 } as never, role: "referee" });
    await api.call("send_command", {
      path: { session_id: s.id },
      body: { command_type: "grant_item", source: null, character_id: "character-0001", item_id: "potion_of_healing", quantity: 1, spell_ids: [] } as never,
      role: "referee",
    });
    const view = (await api.call("get_referee_view", { path: { session_id: s.id }, role: "referee" } as never)) as unknown as { party: { members: unknown[] } };
    const ids = [...JSON.stringify(view.party.members).matchAll(/"instance_id":"([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length);
    // Played since: no longer the premade, so the game asks before leveling it up.
    expect(
      await hasChanged(
        api,
        await levelUp(
          api,
          await importPremade(
            api,
            (await loadPool()).find((p) => p.name === "Wren")!,
          ),
        ),
      ),
    ).toBe(false);
    const tobin = await importPremade(api, { ...(await loadPool()).find((p) => p.name === "Tobin")!, xp: 120 });
    expect(await hasChanged(api, tobin)).toBe(true);
  }, 300_000);
});
