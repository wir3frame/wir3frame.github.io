import { importPremade, premadeAt } from "../src/game/premades/pool";
// Spells in battle for a first-level party: a declared spell is cast, by the player or by Quick.
import { describe, expect, it } from "vitest";
import type { AnyCommand, TacticalTurnPreview, TacticalView } from "../src/engine/api";
import { sendAsReferee } from "../src/module/runtime";
import { premadeParty } from "./premade-party";
import { buildProving, PROVING_DUNGEON } from "../src/game/adventures/proving-source";
import { bootNodeEngine } from "./node-engine";
import { turnPreview, matchesDeclaration, magicUsable, quickCommand, quickPartyCommand, quickTurn, tacticalOf } from "../src/game/tactical";
import { Game } from "../src/game/store";
import { SCROLL_GP_PER_LEVEL, buyScroll, canRead, loadShopSpells } from "../src/game/magic-shop";
import { gpWorth, purseOf } from "../src/game/sheet";

describe("a declared spell", () => {
  it.each([1, 6])("casts Magic Missile at the nearest foe at level %i", async (level) => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: buildProving().doc as never, role: "referee" });
    const chars = await premadeParty(api, ["Ragnor", "Faelan", "Imra"]);
    if (level === 6) chars[1] = await importPremade(api, {...(await premadeAt("Imra", 6))!, name:"Test mage"});
    const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: chars, seed: 5, ruleset: { combat_mode: "tactical" } }, role: "referee" });
    const path = { session_id: s.id };
    const send = async (c: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, body: c as AnyCommand, query: { include: "view" } });
      expect(o.accepted, `${String(c.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
      return o;
    };
    // A night's sleep in town, then the spells of the day.
    const party = (await send({ command_type: "rest", kind: "night" })).view!.party;
    const elf = party[1]!.id;
    await send({ command_type: "learn_spell", character_id: elf, spell_id: "magic_missile" });
    await send({ command_type: "prepare_spells", character_id: elf, selections: [{ spell_id: "magic_missile" }] });
    await send({ command_type: "enter_dungeon", dungeon_id: PROVING_DUNGEON });
    for (const item_id of ["torch", "tinder_box"])
      await sendAsReferee(api, s.id, { command_type: "grant_item", source: null, character_id: party[0]!.id, item_id, quantity: 1, spell_ids: [] } as AnyCommand);
    await send({ command_type: "light_source", character_id: party[0]!.id, item_id: "torch", until_lit: true });
    await sendAsReferee(api, s.id, {
      command_type: "spawn_monsters",
      source: null,
      template_id: "goblin",
      count_fixed: 3,
      distance_feet: 40,
      stance: "attacks",
      aware: true,
      party_aware: true,
    } as AnyCommand);
    let v = await api.call("get_player_view", { path });
    if (v.mode === "encounter") v = (await send({ command_type: "engage_battle" })).view!;
    let t = tacticalOf(v)!;
    if (!t.round_open)
      t = tacticalOf(
        (
          await send({
            command_type: "declare_tactical_round",
            declarations: [{ character_id: elf, move: null, weapon_id: null, spell_id: "magic_missile", reversed: false, item_id: null, gaze_defense: null }],
          })
        ).view!,
      )!;
    expect(t.declarations[elf], "the declaration stands").toBeTruthy();
    // The party plays the round on Quick: when the elf's turn comes, the spell goes off at a goblin.
    let cast: { event_type: string; target_ids?: string[] } | undefined;
    for (let i = 0; i < 30 && t?.round_open && !cast; i++) {
      if (t.acting.includes(elf)) {
        const preview = await turnPreview(api,s.id,elf,t);
        if (level === 6) expect(preview.magic.find(o=>o.action==="cast")).toMatchObject({targetCount:3,rejection:null});
        expect(t.casting).toContain(elf);
        expect(preview.magic.some(o => matchesDeclaration(t, elf, o) && magicUsable(o) && o.action === "cast")).toBe(true);
        const q = await quickTurn(api, s.id, t, preview);
        const o = await send(q.command as never);
        cast = (o.events as unknown as { event_type: string; target_ids?: string[] }[]).find((e) => e.event_type === "spell_cast");
        expect(cast, `Quick sent ${JSON.stringify(q.command)}`).toBeTruthy();
        break;
      }
      const cmd = await quickPartyCommand(api, s.id, v);
      const o = await send(cmd as never);
      v = o.view!;
      t = tacticalOf(v)!;
    }
    expect(
      cast?.target_ids?.every((id) => id.startsWith("monster")),
      "at a foe",
    ).toBe(true);
  }, 300_000);
});

describe("the magic shop", () => {
  it("sells a scroll of every spell, clerical and arcane, that the buyer can read at once", async () => {
    // BX's Game keeps a little in localStorage.
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage ??= {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const { player: api } = await bootNodeEngine();
    const spells = await loadShopSpells(api);
    const count = (list: string) => spells.filter((s) => s.spell_list === list).length;
    expect(count("magic_user"), "arcane: twelve a level, levels 1–6").toBe(72);
    expect(count("cleric"), "clerical: levels 1–5").toBe(34);
    const info = await api.call("upload_adventure", { body: buildProving().doc as never, role: "referee" });
    const chars = await premadeParty(api, ["Ragnor", "Faelan", "Aldith"]);
    const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids: chars, seed: 7, ruleset: { combat_mode: "tactical" } }, role: "referee" });
    const game = new Game(api);
    await game.open(s.id);
    const member = (name: string) => game.view!.party.find((m) => m.name === name)!;
    const elf = member("Faelan");
    await sendAsReferee(api, s.id, { command_type: "grant_coins", source: null, character_id: elf.id, coins: { gp: 200 } } as AnyCommand);
    await game.open(s.id);
    const before = gpWorth(purseOf(member("Faelan")));
    // A third-level arcane spell for the first-level elf, and a cleric's spell for the cleric.
    const fireball = spells.find((x) => x.id === "fire_ball")!;
    const cure = spells.find((x) => x.id === "cure_light_wounds")!;
    expect(canRead(member("Faelan"), fireball) && !canRead(member("Faelan"), cure) && canRead(member("Aldith"), cure)).toBe(true);
    expect(await buyScroll(game, member("Faelan"), fireball)).toBe(true);
    expect(gpWorth(purseOf(member("Faelan"))), "paid").toBe(before - 3 * SCROLL_GP_PER_LEVEL);
    type Item = { instance_id?: string; identified?: boolean; spells?: string[] };
    const scroll = ((member("Faelan").inventory as { items?: Item[] }).items ?? []).find((i) => i.spells?.includes("fire_ball"));
    expect(scroll?.identified, "identified, so it can be read").toBe(true);
    // Too poor: nothing is taken, nothing given.
    const cleric = member("Aldith");
    const poor = gpWorth(purseOf(cleric));
    const dear = spells.find((x) => x.spell_list === "cleric" && x.level * SCROLL_GP_PER_LEVEL > poor);
    if (dear) {
      expect(await buyScroll(game, cleric, dear)).toBe(false);
      expect(gpWorth(purseOf(member("Aldith")))).toBe(poor);
    }
    // Read in battle: declared at the round's start, then read on the elf's turn.
    await game.send({ command_type: "enter_dungeon", dungeon_id: PROVING_DUNGEON } as AnyCommand);
    // Reading needs light.
    for (const item_id of ["torch", "tinder_box"]) await sendAsReferee(api, s.id, { command_type: "grant_item", source: null, character_id: elf.id, item_id, quantity: 1, spell_ids: [] } as AnyCommand);
    await api.call("send_command", { path: { session_id: s.id }, body: { command_type: "light_source", character_id: elf.id, item_id: "torch", until_lit: true } as AnyCommand });
    await sendAsReferee(api, s.id, {
      command_type: "spawn_monsters",
      source: null,
      template_id: "goblin",
      count_fixed: 4,
      distance_feet: 60,
      stance: "attacks",
      aware: true,
      party_aware: true,
    } as AnyCommand);
    let v = await api.call("get_player_view", { path: { session_id: s.id } });
    if (v.mode === "encounter") v = (await api.call("send_command", { path: { session_id: s.id }, body: { command_type: "engage_battle" } as AnyCommand, query: { include: "view" } })).view!;
    const decl = await api.call("preview_tactical_round", { path: { session_id: s.id } });
    expect(decl.members.find((m) => m.character_id === elf.id)?.scrolls, "the scroll can be declared").toContain(scroll!.instance_id);
    // Declared, then read by Quick on the elf's turn: a fire ball at the goblins.
    const path = { session_id: s.id };
    let o = await api.call("send_command", {
      path,
      body: {
        command_type: "declare_tactical_round",
        declarations: [{ character_id: elf.id, move: null, weapon_id: null, spell_id: null, reversed: false, item_id: scroll!.instance_id, gaze_defense: null }],
      } as AnyCommand,
      query: { include: "view" },
    });
    expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
    let t = tacticalOf(o.view!)!;
    let read: string[] = [];
    for (let i = 0; i < 30 && t?.round_open; i++) {
      const who = t.acting.includes(elf.id) ? elf.id : null;
      const preview = who ? await api.call("preview_tactical_turn", { path: { session_id: s.id, character_id: who } }) : null;
      if (preview) {
        expect(t.casting).toContain(elf.id);
        expect(preview.magic.some(o => matchesDeclaration(t, elf.id, o) && magicUsable(o) && o.item_id === scroll!.instance_id)).toBe(true);
      }
      const cmd = preview
        ? (await quickTurn(api, s.id, t, preview)).command
        : await quickPartyCommand(api, s.id, o.view!);
      o = await api.call("send_command", { path, body: cmd!, query: { include: "view" } });
      expect(o.accepted, JSON.stringify(o.rejections)).toBe(true);
      if (who) {
        read = (o.events as unknown as { event_type: string }[]).map((e) => e.event_type);
        break;
      }
      t = tacticalOf(o.view!)!;
    }
    expect(read, "Quick reads the declared scroll").toContain("spell_cast");
  }, 300_000);
});

describe("Quick's choice of a spell's mode", () => {
  it("puts a group to sleep, not one creature of 4+1 Hit Dice", () => {
    const foe = { id: "monster-0001", side: "monsters", able: true, square: [3, 0] };
    const t = { combatants: [{ id: "character-0001", side: "party", able: true, square: [0, 0] }, foe] } as unknown as TacticalView;
    const opt = (spell_mode: string) => ({
      action: "cast",
      spell_id: "sleep",
      spell_mode,
      reversed: false,
      item_id: null,
      accepted_untargeted: false,
      targets: [foe.id],
      aim: null,
      rejection: null,
      puts_away: [],
    });
    const p = { character_id: "character-0001", magic: [opt("single_4_plus"), opt("hd_budget")], attacks: [], moves: [] } as unknown as TacticalTurnPreview;
    const cmd = quickCommand(t, p) as unknown as { action: { spell_mode: string; targets: string[] } };
    expect(cmd.action.spell_mode).toBe("hd_budget");
    expect(cmd.action.targets).toEqual([foe.id]);
  });
});
