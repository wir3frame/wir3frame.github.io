// The Iron Teeth of Blackspur: a one-level adventure for six first-level characters. Built from
// src/game/adventures/blackspur-source.ts with the engine's own templates, it must match the committed
// blackspur.bxmod.json (run with UPDATE_MODULE=1 to rewrite it), validate, reach every room from the
// gate, keep to a spine from the gate to the warlord's hall, and carry enough treasure and XP for a
// party of six to reach second level. It plays: the quests, the pens, the secret mint, the locked
// vault, and Warlord Gharak's battle on its hand-made field, fought by a party of six first-level
// characters.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { premadeParty } from "./premade-party";
import type { AdventureDocument, AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { Adventure, Coins, LevelSpec } from "../src/engine/bxapi";
import { pack, unpack } from "../src/module/bxmod";
import { type EventUI, EventRuntime, type Page, sendAsReferee } from "../src/module/runtime";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import { BLACKSPUR_DUNGEON as D, BLACKSPUR_NAME, buildBlackspur } from "../src/game/adventures/blackspur-source";
import { SetPieces } from "../src/game/setpieces";
import type { Game } from "../src/game/store";
import { quickPartyCommand, rulesetFor, tacticalOf } from "../src/game/tactical";
import { moreSeeds, winsNeeded } from "./expedition-battle";
import { bootNodeEngine } from "./node-engine";
import { closeSetPieceCells } from "../src/module/setpiece-place";
import { compileSetPiece, setBattlefieldCommand } from "../src/module/setpiece";

const FILE = fileURLToPath(new URL("../src/game/adventures/blackspur.bxmod.json", import.meta.url));
const body = (doc: AdventureDocument) => doc as unknown as Record<string, unknown>;
/** The sample party's six: a fighter, a dwarf, a cleric, a thief, an elf and a magic-user. */
const SIX = ["Sela", "Bram", "Tomas", "Pip", "Ilse", "Imra"];

async function build(api: BxApi) {
  const monster = async (id: string) => (await api.call("get_monster", { path: { monster_id: id } })) as unknown as Record<string, unknown>;
  const gear = (await api.call("get_equipment_item", { path: { item_id: "crowbar" } })) as unknown as Record<string, unknown>;
  return buildBlackspur({ hobgoblin: await monster("hobgoblin"), medium: await monster("medium"), gear });
}

async function catalogs(api: BxApi) {
  const ids = async (op: "list_monsters" | "list_equipment") => {
    const out = new Set<string>();
    for (let offset = 0; ; offset += 200) {
      const page = await api.call(op, { query: { limit: 200, offset } });
      for (const x of page.items as { id: string }[]) out.add(x.id);
      if (page.items.length < 200) break;
    }
    return out;
  };
  return { monsters: await ids("list_monsters"), items: await ids("list_equipment") };
}

const gpOf = (c: Coins) => c.pp * 5 + c.gp + c.ep / 2 + c.sp / 10 + c.cp / 100;
const featureGp = (f: LevelSpec["areas"][number]["features"][number]) => gpOf(f.coins) + f.valuables.reduce((s, v) => s + v.value_gp, 0);

describe("The Iron Teeth of Blackspur", () => {
  it("is built from its source, validates, keeps to a spine, and pays a party of six a level", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = await build(api);
    const text = `${JSON.stringify(pack(doc, bx), null, 1)}\n`;
    if (process.env.UPDATE_MODULE) writeFileSync(FILE, text);
    expect(unpack(readFileSync(FILE, "utf8")), "blackspur.bxmod.json is out of date: run with UPDATE_MODULE=1").toEqual(unpack(text));

    const check = await api.call("validate_adventure", { body: body(doc) });
    expect(check.valid, JSON.stringify(check).slice(0, 1500)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);

    const p = doc.payload as unknown as Adventure;
    expect(p.name).toBe(BLACKSPUR_NAME);
    const levels = p.dungeons[0]!.levels;
    expect(levels).toHaveLength(1);
    const l = levels[0]!;

    // Every room is reachable from the gate, and the rooms form a tree: from the gate, each room is
    // reached one way only, so there are no loops to get lost in.
    const roomAt = new Map<string, string>();
    for (const a of l.areas) for (const [x, y] of a.cells) roomAt.set(`${x},${y}`, a.id);
    const step: Record<string, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
    const open = (x: number, y: number, dir: string) =>
      !!l.edges[dir === "north" ? `${x},${y}:north` : dir === "west" ? `${x},${y}:west` : dir === "south" ? `${x},${y + 1}:north` : `${x + 1},${y}:west`];
    const seen = new Set<string>();
    const parent = new Map<string, string>();
    const queue: [number, number, string][] = [[l.entrance[0], l.entrance[1], "toll-gate"]];
    while (queue.length) {
      const [x, y, from] = queue.shift()!;
      const k = `${x},${y}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const room = roomAt.get(k);
      const last = room ?? from;
      if (room && room !== from && !parent.has(room)) parent.set(room, from);
      for (const [dir, [dx, dy]] of Object.entries(step)) if (open(x, y, dir)) queue.push([x + dx, y + dy, last]);
    }
    for (const a of l.areas) for (const [x, y] of a.cells) expect(seen.has(`${x},${y}`), `${a.name} at ${x},${y}`).toBe(true);
    // The spine: gate, watch, muster hall, forge, shrine, hall, vault.
    const path = (id: string): string[] => (parent.has(id) ? [...path(parent.get(id)!), id] : [id]);
    expect(path("plunder-vault")).toEqual(["toll-gate", "gate-watch", "muster-hall", "forge", "war-shrine", "warlord-hall", "plunder-vault"]);
    // Every other room hangs off the spine, at most two rooms deep.
    for (const a of l.areas)
      expect(path(a.id).filter((r) => !["toll-gate", "gate-watch", "muster-hall", "forge", "war-shrine", "warlord-hall", "plunder-vault"].includes(r)).length, a.id).toBeLessThanOrEqual(2);

    // Treasure and XP. A party of six must earn, per member, a magic-user's 2,500 XP for second level,
    // even if they miss the hidden caches and the mint, without burying first-level characters in gold.
    // Treasure counts what's brought home; monsters count their XP; the quests award theirs to each member.
    const features = l.areas.flatMap((a) => a.features);
    const treasure = features.reduce((s, f) => s + featureGp(f), 0);
    // Hidden: caches that must be searched for, and the mint behind its secret door.
    const hidden = l.areas.flatMap((a) => a.features.filter((f) => f.hidden || a.id === "mint")).reduce((s, f) => s + featureGp(f), 0);
    const xpOf = new Map<string, number>();
    for (const m of (p.monsters ?? []) as { id: string; xp: number }[]) xpOf.set(m.id, m.xp);
    let monsterXp = 0;
    for (const a of l.areas)
      for (const m of a.encounter?.monsters ?? []) {
        const xp = xpOf.get(m.template_id) ?? ((await api.call("get_monster", { path: { monster_id: m.template_id } })) as unknown as { xp: number }).xp;
        monsterXp += xp * (m.count_fixed ?? 0);
      }
    const questXp = p.quests.flatMap((q) => q.rewards).reduce((s, r) => s + ((r as { amount?: number }).amount ?? 0), 0);
    const full = (treasure + monsterXp) / 6 + questXp;
    const found = (treasure - hidden + monsterXp) / 6 + questXp;
    console.log(
      `Per member: ${Math.round(full)} XP with everything, ${Math.round(found)} without the hidden caches and the mint (treasure ${treasure} gp, hidden ${hidden}, monsters ${monsterXp} XP, quests ${questXp} each)`,
    );
    expect(full, "everything found").toBeGreaterThanOrEqual(2500);
    expect(found, "without the hidden caches and the mint").toBeGreaterThanOrEqual(2500);
    // …and short of a cleric's third level, at 3,000.
    expect(full, "not a fortune").toBeLessThan(2900);

    // Each key is in a cache, and the vault's door names it.
    expect(features.flatMap((f) => f.item_ids)).toEqual(expect.arrayContaining(["vault-key", "gharak-helm"]));
    expect(Object.values(l.edges).some((e) => (e as { key_item_id?: string }).key_item_id === "vault-key" || JSON.stringify(e).includes("vault-key"))).toBe(true);
  }, 120000);

  it("plays: the quests, the pens, the mint, the vault, and Gharak's battle on its own field", async () => {
    const { player: api } = await bootNodeEngine();
    const { doc, bx } = await build(api);
    // As BX installs it: the set piece's closed cells walled off (module/setpiece-place.ts).
    const info = await api.call("upload_adventure", { body: body(closeSetPieceCells(doc, bx)), role: "referee" });
    const character_ids = await premadeParty(api, SIX);
    const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 3, ruleset: rulesetFor(bx.ruleset) }, role: "referee" });
    const path = { session_id: session.id };
    let view: PlayerView = await api.call("get_player_view", { path });
    const host = {
      api,
      sessionId: () => session.id,
      view: () => view,
      async referee(cmd: AnyCommand) {
        const r = await sendAsReferee(api, session.id, cmd);
        view = await api.call("get_player_view", { path });
        return r.outcome;
      },
      say: () => {},
    };
    const game = {
      api,
      get view() {
        return view;
      },
      session,
      referee: host.referee,
    } as unknown as Game;
    const pieces = new SetPieces(game, () => bx);
    const ui = new Player();
    const rt = new EventRuntime(host, bx as Sidecar, ui);
    const send = async (b: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, body: b as AnyCommand, query: { include: "view" } });
      if (o.accepted) {
        view = o.view!;
        await rt.afterChange();
        await pieces.update();
      }
      return o;
    };
    const must = async (b: Record<string, unknown>) => {
      const o = await send(b);
      expect(o.accepted, `${String(b.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
    };
    const place = (x: number, y: number, facing: string) =>
      host.referee({ command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: D, level_number: 1, position: [x, y], facing } } as unknown as AnyCommand);
    const resolve = (area_id: string) => host.referee({ command_type: "resolve_area", source: null, dungeon_id: D, level_number: 1, area_id } as AnyCommand);
    /** Fight out any battle that's on (a wandering patrol, say) with Quick. */
    const fightOut = async () => {
      if (view.mode === "encounter") await must({ command_type: "engage_battle" });
      for (let n = 0; tacticalOf(view) && n < 600; n++) await must((await quickPartyCommand(api, session.id, view))! as unknown as Record<string, unknown>);
    };
    const flags = async () => (await api.call("get_referee_view", { path, role: "referee" })).flags as Record<string, unknown>;

    // Ferrow's Crossing: the start text, the Reeve's quest and the drover's.
    await rt.opened();
    expect(ui.saw(/Ferrow's Crossing, on market day/)).toBe(true);
    ui.prefer = ["We'll go."];
    await rt.runAction("marta");
    ui.prefer = ["We'll find her."];
    await rt.runAction("brannoc");
    expect(view.quests.map((q) => q.id)).toEqual(expect.arrayContaining(["teeth", "hulda"]));

    // The gate, and the plaque's hint.
    await must({ command_type: "enter_dungeon", dungeon_id: D });
    expect(view.location.position).toEqual([10, 18]);
    const first = view.party[0]!.id;
    for (const item_id of ["torch", "tinder_box"]) await host.referee({ command_type: "grant_item", source: null, character_id: first, item_id, quantity: 1, spell_ids: [] } as unknown as AnyCommand);
    await must({ command_type: "light_source", character_id: first, item_id: "torch", until_lit: true });
    await place(11, 17, "north");
    await rt.runAction("plaque");
    expect(ui.saw(/BEHIND THE FIRE/)).toBe(true);

    // The pens: Hulda is freed.
    for (const a of ["gate-watch", "muster-hall", "forge", "pens"]) await resolve(a);
    await place(10, 16, "north");
    await must({ command_type: "open_door", direction: "north" });
    await must({ command_type: "move_party", direction: "north" });
    expect(view.quests.find((q) => q.id === "teeth")!.objectives.find((o) => o.id === "hold")?.state).toBe("complete");
    await place(20, 9, "east");
    ui.prefer = ["Free them."];
    await must({ command_type: "open_door", direction: "east" });
    await must({ command_type: "move_party", direction: "east" });
    expect((await flags())["hulda.freed"]).toBe(true);

    // The mint, behind the forge's secret door.
    await place(18, 11, "south");
    expect((await send({ command_type: "move_party", direction: "south" })).accepted).toBe(false);
    await host.referee({
      command_type: "set_door_state",
      source: null,
      dungeon_id: D,
      level_number: 1,
      x: 18,
      y: 11,
      direction: "south",
      open: true,
      wedged: null,
      discovered: true,
      unlocked: true,
      held_turns: null,
      hold_caster_level: null,
      wizard_lock_level: null,
    } as AnyCommand);
    await must({ command_type: "move_party", direction: "south" });
    await must({ command_type: "move_party", direction: "south" });
    for (const dir of ["east", "east"]) await must({ command_type: "move_party", direction: dir });
    await must({ command_type: "open_door", direction: "east" });
    await must({ command_type: "move_party", direction: "east" });
    expect(view.location.position).toEqual([21, 13]);
    await fightOut();
    await must({ command_type: "take_treasure", feature_id: "counting-table" });

    // The vault is locked until the warlord's key is found.
    await place(5, 2, "west");
    expect((await send({ command_type: "move_party", direction: "west" })).accepted).toBe(false);

    // The warlord's hall: in through the war doors from the shrine, and the battle is on the set piece.
    await fightOut();
    await resolve("war-shrine");
    await place(15, 2, "west");
    expect(pieces.active).toBeNull();
    await must({ command_type: "open_door", direction: "west" });
    await must({ command_type: "move_party", direction: "west" });
    expect(["encounter", "tactical"]).toContain(view.mode);
    expect(pieces.active?.ref).toBe(`${D}:1:warlord-hall`);
    if (view.mode === "encounter") await must({ command_type: "engage_battle" });
    const t = tacticalOf(view)!;
    expect([t.width, t.height]).toEqual([18, 12]);
    // Gharak and his two bodyguards, at the north end by his seat (the referee sees them all; the party only what the torch lights).
    const grid = ((await api.call("get_referee_view", { path, role: "referee" })) as unknown as { battle: { grid: { positions: Record<string, { square: [number, number] }> } } }).battle.grid;
    const foes = Object.entries(grid.positions).filter(([id]) => id.startsWith("monster-"));
    expect(foes).toHaveLength(3);
    for (const [, p] of foes) expect(p.square[1]).toBeLessThanOrEqual(4);

    // Six first-level characters, fighting it out with Quick.
    for (let n = 0; tacticalOf(view) && n < 600; n++) await must((await quickPartyCommand(api, session.id, view))! as unknown as Record<string, unknown>);
    expect(tacticalOf(view)).toBeNull();
    const standing = view.party.filter((m) => m.current_hp > 0).length;
    console.log(`Gharak's battle: ${view.mode}, ${standing} of 6 standing`);
    if (view.mode === "game_over") return;
    expect(view.quests.find((q) => q.id === "teeth")!.objectives.find((o) => o.id === "gharak")?.state).toBe("complete");

    // The war chest: the helm and the key. The vault opens.
    await place(9, 2, "north");
    await must({ command_type: "take_treasure", feature_id: "war-chest" });
    expect((await flags())["helm.taken"]).toBe(true);
    // A pillar stands in the cell south-west: the party can't walk into it, but can go round. (The
    // one due west stays open, or the cell between it, the statue and the brazier would be cut off.)
    await must({ command_type: "move_party", direction: "south" });
    expect((await send({ command_type: "move_party", direction: "west" })).accepted).toBe(false);
    expect(view.location.position).toEqual([9, 3]);
    for (const dir of ["south", "west", "west", "north", "north"]) await must({ command_type: "move_party", direction: dir });
    expect(view.location.position).toEqual([7, 2]);
    await place(5, 2, "west");
    await must({ command_type: "open_door", direction: "west" });
    await must({ command_type: "move_party", direction: "west" });
    expect(view.location.position).toEqual([4, 2]);

    // Home with the helm: Hulda's reward, and the adventure ends.
    await place(10, 18, "south");
    await must({ command_type: "travel_to_town" });
    await rt.afterChange();
    expect(view.mode).toBe("victory");
    expect(view.journal.map((j) => j.text).join("\n")).toMatch(/first wagons are rolling/);
  }, 300000);
});

describe("Gharak's set piece", () => {
  it("is laid out whatever the dice: the party can't be surprised into a round before it", async () => {
    const { player: api } = await bootNodeEngine();
    const { adventure, bx } = unpack(readFileSync(FILE, "utf8"));
    expect(validateSidecar(bx!, adventure).filter((i) => i.path.startsWith("set_pieces"))).toEqual([]);
    const info = await api.call("upload_adventure", { body: adventure as unknown as Record<string, unknown>, role: "referee" });
    const character_ids = await premadeParty(api, SIX);
    for (let seed = 1; seed <= 10; seed++) {
      const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed, ruleset: rulesetFor(bx?.ruleset) }, role: "referee" });
      const path = { session_id: s.id };
      let view: PlayerView = await api.call("get_player_view", { path });
      const game = {
        api,
        get view() {
          return view;
        },
        session: s,
        async referee(cmd: AnyCommand) {
          const r = await sendAsReferee(api, s.id, cmd);
          view = await api.call("get_player_view", { path });
          return r.outcome;
        },
      } as unknown as Game;
      const pieces = new SetPieces(game, () => bx!);
      const send = async (b: Record<string, unknown>) => {
        const o = await api.call("send_command", { path, body: b as AnyCommand, query: { include: "view" } });
        expect(o.accepted, `${String(b.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
        view = o.view!;
        await pieces.update();
      };
      await send({ command_type: "enter_dungeon", dungeon_id: D });
      await game.referee({ command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: D, level_number: 1, position: [15, 2], facing: "west" } } as unknown as AnyCommand);
      await send({ command_type: "open_door", direction: "west" });
      await send({ command_type: "move_party", direction: "west" });
      if (view.mode === "encounter") await send({ command_type: "engage_battle" });
      const t = tacticalOf(view)!;
      expect([t.width, t.height], `seed ${seed}`).toEqual([18, 12]);
    }
  }, 300000);
});

describe("Blackspur's battles", () => {
  it("can be won by six first-level characters fighting with Quick on each room's set piece, the warlord's hall more than half the time", async () => {
    const { player: api } = await bootNodeEngine();
    const { adventure, bx } = unpack(readFileSync(FILE, "utf8"));
    const info = await api.call("upload_adventure", { body: body(closeSetPieceCells(adventure, bx)), role: "referee" });
    const character_ids = await premadeParty(api, SIX);
    const l = (adventure.payload as unknown as Adventure).dungeons[0]!.levels[0]!;
    const results: Record<string, string> = {};
    for (const a of l.areas) {
      if (!a.encounter) continue;
      const seeds = a.id === "warlord-hall" ? [1, 2, 3, 4, 5, 6] : [1, 2, 3];
      for (const seed of seeds) {
        const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed, ruleset: rulesetFor(bx?.ruleset) }, role: "referee" });
        const path = { session_id: s.id };
        let view: PlayerView = await api.call("get_player_view", { path });
        const send = async (b: AnyCommand) => {
          const o = await api.call("send_command", { path, body: b, query: { include: "view" } });
          if (o.accepted) view = o.view!;
          return o;
        };
        await send({ command_type: "enter_dungeon", dungeon_id: D } as AnyCommand);
        const first = view.party[0]!.id;
        for (const item_id of ["torch", "tinder_box"])
          await sendAsReferee(api, s.id, { command_type: "grant_item", source: null, character_id: first, item_id, quantity: 1, spell_ids: [] } as unknown as AnyCommand);
        await send({ command_type: "light_source", character_id: first, item_id: "torch", until_lit: true } as AnyCommand);
        // Into the room from outside it, through whichever way in is open.
        const inside = new Set(a.cells.map(([x, y]) => `${x},${y}`));
        let entered = false;
        for (const [x, y] of a.cells)
          for (const [dir, dx, dy] of [
            ["north", 0, -1],
            ["south", 0, 1],
            ["east", 1, 0],
            ["west", -1, 0],
          ] as const) {
            if (entered || inside.has(`${x - dx},${y - dy}`)) continue;
            const placed = await sendAsReferee(api, s.id, {
              command_type: "place_party",
              source: null,
              location: { kind: "dungeon", dungeon_id: D, level_number: 1, position: [x - dx, y - dy], facing: dir },
            } as unknown as AnyCommand);
            if (!placed.outcome.accepted) continue;
            view = await api.call("get_player_view", { path });
            await send({ command_type: "open_door", direction: dir } as AnyCommand);
            if (view.mode === "exploring" && (await send({ command_type: "move_party", direction: dir } as AnyCommand)).accepted && view.mode !== "exploring") entered = true;
            if (view.mode !== "exploring") entered = true;
          }
        // As the game does (game/setpieces.ts): the room's set piece, laid out before the first round.
        const sp = bx!.set_pieces![`${D}:1:${a.id}`]!;
        const laid = view.mode === "encounter" || view.mode === "tactical" ? await sendAsReferee(api, s.id, setBattlefieldCommand(compileSetPiece(sp))) : null;
        if (!laid?.outcome.accepted) {
          results[`${a.id}/${seed}`] = `set piece not laid out (${view.mode})`;
          continue;
        }
        view = await api.call("get_player_view", { path });
        if (view.mode === "encounter") await send({ command_type: "engage_battle" } as AnyCommand);
        if (!tacticalOf(view)) {
          results[`${a.id}/${seed}`] = `no battle (${view.mode})`;
          continue;
        }
        for (let n = 0; tacticalOf(view) && n < 600; n++) await send((await quickPartyCommand(api, s.id, view))!);
        results[`${a.id}/${seed}`] = `${view.mode} ${view.party.filter((m) => m.current_hp > 0).length}/6`;
        moreSeeds(seeds, results[`${a.id}/${seed}`]!);
      }
    }
    console.log(JSON.stringify(results, null, 1));
    // Every room but the last is won on all three seeds, or on four of six after a loss; Gharak's hall, a real boss fight even without spells
    // (Quick never casts sleep), at least half the time.
    const fought = (id: string) => Object.keys(results).filter((k) => k.startsWith(`${id}/`)).length;
    const won = (id: string) => Object.entries(results).filter(([k, r]) => k.startsWith(`${id}/`) && r.startsWith("exploring")).length;
    expect(Object.values(results).filter((r) => r.startsWith("set piece not")), JSON.stringify(results)).toEqual([]);
    for (const a of l.areas) if (a.encounter && a.id !== "warlord-hall") expect(won(a.id), `${a.id}: ${JSON.stringify(results)}`).toBeGreaterThanOrEqual(winsNeeded(fought(a.id)));
    expect(won("warlord-hall"), JSON.stringify(results)).toBeGreaterThanOrEqual(3);
  }, 900000);
});

class Player implements EventUI {
  pages: Page[] = [];
  prefer: string[] = [];
  answer = "";
  async page(p: Page) {
    this.pages.push(p);
    const i = p.buttons.findIndex((b) => this.prefer.includes(b));
    return i < 0 ? 0 : i;
  }
  async input(p: Page) {
    this.pages.push(p);
    return this.answer;
  }
  async pickMember(p: Page, members: PlayerView["party"]) {
    this.pages.push(p);
    return members[0]!.id;
  }
  saw(re: RegExp) {
    return this.pages.some((p) => re.test(p.text));
  }
}
