// Magic on the grid (TACTICAL-PLAN.md T5): The Proving Grounds module, and the T5 checkpoint: every
// spell in levels 1–6 that's aimed at an area is cast on the grid, and what's drawn for it matches
// the engine's area preview.
import { describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import { sendAsReferee } from "../src/module/runtime";
import { buildProving, SET_PIECES, type SetPiece } from "../src/game/adventures/proving-source";
import { provingParty, startTrial } from "./proving";
import { pathTo, quickPartyCommand, strikeCommand, tacticalOf } from "../src/game/tactical";
import { beatsFor, sceneFrom } from "../src/game/playback";
import { bootNodeEngine } from "./node-engine";

const doc = () => buildProving().doc as unknown as Record<string, unknown>;

describe("The Proving Grounds", () => {
  it("validates, and each set piece starts a battle on the grid", async () => {
    const { player: api } = await bootNodeEngine();
    const check = await api.call("validate_adventure", { body: doc() });
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    const info = await api.call("upload_adventure", { body: doc(), role: "referee" });
    const chars = await provingParty(api);
    for (const piece of Object.keys(SET_PIECES) as SetPiece[]) {
      const t = await startTrial(api, info.id!, chars);
      const v: PlayerView = await t.enter(piece);
      expect(v.mode, piece).toBe("tactical");
      expect(tacticalOf(v)!.combatants.filter((c) => c.side === "monsters").length, piece).toBeGreaterThan(0);
      await api.call("delete_session", { path: t.path });
    }
  }, 300_000);
});

type Option = { action: string; item_id: string | null; spell_mode: string | null; targets: string[]; aim: { kind: string } | null; accepted_untargeted: boolean; rejection: unknown };

/** Where an aimed spell should go off in each room: the room, and whether it aims at friends. */
const ROOM: Record<string, SetPiece> = { lightning_bolt: "bolt-gallery", web: "web-pit", sleep: "sleep-dorm" };
const FRIENDLY = /bless|haste|invisibility|resist|protection/;

/**
 * Cast an option on the grid: find an aim the area preview accepts (a foe's square, or a member's for
 * a spell on friends; for a line, from the nearest foe toward the farthest), cast it, and play the
 * events back. Returns what the preview said and what playback burst over.
 */
async function castOnGrid(api: BxApi, trial: Awaited<ReturnType<typeof startTrial>>, who: string, o: Option, spell: string) {
  const v = await api.call("get_player_view", { path: trial.path });
  const t = tacticalOf(v)!;
  const me = t.combatants.find((c) => c.id === who)!;
  const dist = (q: readonly number[]) => Math.max(Math.abs(q[0]! - me.square[0]), Math.abs(q[1]! - me.square[1]));
  const foes = t.combatants.filter((c) => c.side === "monsters" && c.able).sort((a, b) => dist(a.square) - dist(b.square));
  const friends = t.combatants.filter((c) => c.side === "party");
  const action = { character_id: who, action: o.action, item_id: o.item_id, spell_id: null, spell_mode: o.spell_mode, reversed: false };
  const tries: { aim: number[] | null; toward: number[] | null; targets: string[] }[] = [];
  if (o.aim?.kind === "line") for (const f of foes) tries.push({ aim: f.square, toward: foes.at(-1)!.square === f.square ? [f.square[0], f.square[1] + 1] : foes.at(-1)!.square, targets: [] });
  else if (o.aim) for (const c of FRIENDLY.test(spell) ? [...friends, ...foes] : [...foes, ...friends]) tries.push({ aim: c.square, toward: null, targets: [] });
  else for (const id of FRIENDLY.test(spell) ? o.targets : [...o.targets].sort((a) => (a.startsWith("monster") ? -1 : 1))) tries.push({ aim: null, toward: null, targets: [id] });
  for (const tr of tries) {
    const body = { ...action, aim: tr.aim, toward: tr.toward, targets: tr.targets };
    const preview = await api.call("preview_tactical_area", { path: trial.path, body: body as never });
    if (preview.rejections.length) continue;
    const before = t;
    const out = await trial.send({ command_type: "take_tactical_action", action: body });
    const scene = sceneFrom(before);
    const bursts: string[][] = [];
    for (const b of beatsFor(out.events, scene, tr.aim ? { area: preview.squares.map((q) => [q[0], q[1]] as [number, number]) } : null)) {
      b.start?.(scene);
      b.at(scene, 0.5);
      if (scene.spell?.stage === "burst") bursts.push(scene.spell.area.map((q) => `${q[0]},${q[1]}`).sort());
      b.at(scene, 1);
    }
    const taken = new Set<string>();
    for (const e of out.events as unknown as { event_type: string; target_ids?: string[] }[])
      if (e.event_type === "spell_cast" || e.event_type === "targets_selected") for (const id of e.target_ids ?? []) taken.add(id);
    return { preview, out, bursts, taken: [...taken], aimed: !!tr.aim };
  }
  throw new Error(`${spell}: no aim the area preview accepts (${tries.length} tried)`);
}

describe("magic on the grid", () => {
  it("casts every spell of levels 1–6 that's aimed or takes a group, and draws it where the area preview says", async () => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: doc(), role: "referee" });
    const chars = await provingParty(api);
    const spells = (await api.call("list_spells", { query: { limit: 200 } } as never)).items as { id: string; level: number; spell_list: string }[];
    const cast: string[] = [];
    for (const sp of spells.filter((x) => x.level <= 6)) {
      const trial = await startTrial(api, info.id!, chars);
      const who = sp.spell_list === "cleric" ? trial.ids[1]! : trial.ids[2]!;
      const scroll = await trial.give(who, "spell_scroll_1", [sp.id]);
      const v = await trial.enter(ROOM[sp.id] ?? "fire-hall");
      expect(v.mode, sp.id).toBe("tactical");
      const declared = await trial.send({ command_type: "declare_tactical_round", declarations: [{ character_id: who, item_id: scroll }] });
      if (!tacticalOf(declared.view!)?.acting.includes(who)) {
        await api.call("delete_session", { path: trial.path });
        continue;
      }
      const options = (await api.call("preview_tactical_turn", { path: { session_id: trial.sid, character_id: who } })).magic as Option[];
      const o = options.find((x) => x.item_id === scroll && !x.rejection && (x.aim || (sp.id === "sleep" && x.targets.length)));
      if (o) {
        const r = await castOnGrid(api, trial, who, o, sp.id);
        expect(r.out.accepted, `${sp.id}: ${JSON.stringify(r.out.rejections)}`).toBe(true);
        // Every creature the spell took is one the preview said it would.
        if (r.preview.affected.length) for (const id of r.taken) expect(r.preview.affected, `${sp.id} took ${id}`).toContain(id);
        // Playback bursts over exactly the squares the preview gave.
        if (r.aimed) expect(r.bursts[0], sp.id).toEqual(r.preview.squares.map((q) => `${q[0]},${q[1]}`).sort());
        cast.push(sp.id);
      }
      await api.call("delete_session", { path: trial.path });
    }
    expect(cast.sort()).toEqual(["bless", "confusion", "death_spell", "dispel_magic", "fire_ball", "haste", "invisibility_10_radius", "lightning_bolt", "resist_cold", "sleep", "web"]);
  }, 900_000);

  it("throws flasks at the living and the fallen, and aims wands, drawn where the preview says", async () => {
    const { player: api } = await bootNodeEngine();
    const info = await api.call("upload_adventure", { body: doc(), role: "referee" });
    const chars = await provingParty(api);
    const optionsOf = async (trial: Awaited<ReturnType<typeof startTrial>>, who: string) =>
      (await api.call("preview_tactical_turn", { path: { session_id: trial.sid, character_id: who } })).magic as Option[];

    // Oil and holy water at the zombies: each flies in an arc and bursts on a zombie.
    for (const flask of ["oil_flask", "holy_water"]) {
      const trial = await startTrial(api, info.id!, chars);
      const who = trial.ids[0]!;
      const item = await trial.give(who, flask);
      await trial.enter("oil-crypt");
      await trial.send({ command_type: "declare_tactical_round", declarations: [] });
      const o = (await optionsOf(trial, who)).find((x) => x.item_id === item && x.targets.some((id) => id.startsWith("monster")));
      expect(o, `${flask} is offered at a zombie`).toBeTruthy();
      const r = await castOnGrid(api, trial, who, o!, flask);
      expect(r.out.accepted, JSON.stringify(r.out.rejections)).toBe(true);
      expect(r.bursts.length, `${flask} bursts`).toBeGreaterThan(0);
      await api.call("delete_session", { path: trial.path });
    }

    // The troll: beaten down, it lies as a body that will get up; oil thrown on the body is offered.
    // The party is rolled up afresh each run, so a fight can go wrong (the keepers fall first): try again.
    let offered = false;
    for (let attempt = 0; attempt < 4 && !offered; attempt++) {
      const trial = await startTrial(api, info.id!, chars, 3 + attempt);
      for (const id of trial.ids) await trial.give(id, "oil_flask");
      let v = await trial.enter("troll-den");
      for (let n = 0; n < 200 && tacticalOf(v) && !offered; n++) {
        const t = tacticalOf(v)!;
        const trollGroup = v.encounter?.groups.find((g) => g.family_id === "troll" || g.label === "troll")?.id;
        const body = t.bodies.find((bd) => bd.group_id === trollGroup);
        const who = t.round_open ? t.acting[0] : null;
        if (body && who) {
          const o = (await optionsOf(trial, who)).find((x) => x.item_id === "oil_flask" && !x.rejection && x.targets.includes(body.id));
          if (o) {
            offered = true;
            const out = await trial.send({
              command_type: "take_tactical_action",
              action: { character_id: who, action: "use_item", item_id: "oil_flask", targets: [body.id], aim: null, toward: null },
            });
            expect(out.accepted, JSON.stringify(out.rejections)).toBe(true);
            break;
          }
          // A flask isn't thrown at the square beside the thrower: step back from the body first.
          const me = t.combatants.find((c) => c.id === who)!;
          const pv = await api.call("preview_tactical_turn", { path: { session_id: trial.sid, character_id: who } });
          const back = pv.moves.find((m) => Math.max(Math.abs(m.square[0] - body.square[0]), Math.abs(m.square[1] - body.square[1])) === 2 && !m.ends_move);
          const path = back ? pathTo(pv, me.square, back.square) : null;
          if (path && t.movement_left[who]) {
            v = (await trial.send({ command_type: "move_combatant", character_id: who, path })).view!;
            continue;
          }
        }
        for (const id of trial.ids)
          await sendAsReferee(api, trial.sid, { command_type: "heal_member", source: null, character_id: id, amount: 100, amount_dice: null, healing_source: "magical" } as AnyCommand);
        // Strike the troll first, so it falls while its keepers still fight.
        const now = await api.call("get_player_view", { path: trial.path });
        const tt = tacticalOf(now)!;
        const troll = now.encounter?.groups.find((g) => g.family_id === "troll" || g.label === "troll")?.members[0]?.id;
        const actor = tt.round_open ? tt.acting[0] : null;
        const pv = actor ? await api.call("preview_tactical_turn", { path: { session_id: trial.sid, character_id: actor } }) : null;
        const cmd = (actor && troll && pv && strikeCommand(actor, pv, troll)) || (await quickPartyCommand(api, trial.sid, now))!;
        v = (await trial.send(cmd as never)).view!;
      }
      await api.call("delete_session", { path: trial.path });
    }
    expect(offered, "oil on the troll's body").toBe(true);

    // Wands of fire balls, lightning bolts and cold, aimed in the fire hall.
    for (const wand of ["wand_of_fire_balls", "wand_of_lightning_bolts", "wand_of_cold"]) {
      const trial = await startTrial(api, info.id!, chars);
      const who = trial.ids[2]!;
      const item = await trial.give(who, wand);
      await trial.enter(wand === "wand_of_lightning_bolts" ? "bolt-gallery" : "fire-hall");
      await trial.send({ command_type: "declare_tactical_round", declarations: [] });
      const o = (await optionsOf(trial, who)).find((x) => x.item_id === item && !x.rejection);
      expect(o?.aim, `${wand} is aimed`).toBeTruthy();
      const r = await castOnGrid(api, trial, who, o!, wand);
      expect(r.out.accepted, `${wand}: ${JSON.stringify(r.out.rejections)}`).toBe(true);
      expect(r.bursts[0], wand).toEqual(r.preview.squares.map((q) => `${q[0]},${q[1]}`).sort());
      await api.call("delete_session", { path: trial.path });
    }
  }, 900_000);

  it("plays a dragon's breath and a basilisk's gaze from the monster at those it catches", async () => {
    const { player: api } = await bootNodeEngine();
    const chars = await provingParty(api);
    for (const [template_id, look] of [
      ["white_dragon", "breath"],
      ["basilisk", "gaze"],
    ] as const) {
      const d = buildProving().doc as unknown as { payload: { dungeons: { levels: { areas: { id: string; encounter: { monsters: unknown[] } }[] }[] }[] } };
      d.payload.dungeons[0]!.levels[0]!.areas.find((a) => a.id === "fire-hall")!.encounter.monsters = [{ template_id, count_fixed: 1, count_dice: null, hit_points: null, leader_line: null }];
      const info = await api.call("upload_adventure", { body: d as never, role: "referee" });
      const trial = await startTrial(api, info.id!, chars);
      let v = await trial.enter("fire-hall");
      let seen: string[] | null = null;
      for (let n = 0; n < 40 && tacticalOf(v) && !seen; n++) {
        const before = tacticalOf(v)!;
        const o = await api.call("send_command", { path: trial.path, body: (await quickPartyCommand(api, trial.sid, v))!, query: { include: "view" } });
        const saves = (o.events as unknown as { event_type: string; target_id?: string }[]).filter((e) => e.event_type === "saving_throw_rolled" && e.target_id?.startsWith("character"));
        const scene = sceneFrom(before);
        for (const b of beatsFor(o.events, scene)) {
          b.start?.(scene);
          b.at(scene, 0.5);
          if (scene.spell?.look === look) {
            expect(scene.spell.from, look).toEqual(before.combatants.find((c) => c.side === "monsters")!.square);
            expect(scene.spell.to.length, look).toBe(new Set(saves.map((e) => e.target_id!)).size);
            seen = [...new Set(saves.map((e) => e.target_id!))];
          }
          b.at(scene, 1);
        }
        v = o.view!;
      }
      expect(seen?.length, `${template_id}'s ${look} is played`).toBeGreaterThan(0);
      await api.call("delete_session", { path: trial.path });
    }
  }, 600_000);

  it("plays burning oil's second die, at the round's end, as flames on the creature", () => {
    const t = { bodies: [], combatants: [{ id: "monster-0001", group_id: "group-0001", side: "monsters", square: [3, 4], facing: "south", able: true }] } as never;
    const scene = sceneFrom(t);
    const looks: string[] = [];
    const floats: string[] = [];
    for (const b of beatsFor([{ event_type: "damage_dealt", target_id: "monster-0001", attacker_id: null, amount: 3, rolls: [3], keys: ["fire"], non_regenerable: false }] as never, scene)) {
      b.start?.(scene);
      b.at(scene, 0.5);
      if (scene.spell) looks.push(`${scene.spell.look}@${scene.spell.area.map((q) => q.join(",")).join(" ")}`);
      b.at(scene, 1);
    }
    for (const f of scene.floats) floats.push(f.text);
    expect(looks).toContain("burning@3,4");
    expect(floats).toContain("−3 burning");
  });
});
