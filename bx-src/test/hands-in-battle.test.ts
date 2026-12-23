// How hirelings behave (phase 5): porters keep out of a fight, a hired healer heals, and new
// hirelings find their place in the marching order.
import { describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import { board, hire, inLine } from "../src/game/hiring";
import { healingOffer, holdsBack, quickPartyCommand, quickTurn, rulesetFor, shelters, tacticalOf, turnPreview } from "../src/game/tactical";
import { sendAsReferee } from "../src/module/runtime";
import { compileSetPiece, setBattlefieldCommand } from "../src/module/setpiece";
import { bootNodeEngine } from "./node-engine";
import { premadeParty, SIX } from "./premade-party";

type Field = Parameters<typeof quickTurn>[2];
type Turn = Parameters<typeof quickTurn>[3];
const at = (id: string, side: "party" | "monsters", square: [number, number], able = true) => ({ id, side, square, able });
const field = (...combatants: ReturnType<typeof at>[]) =>
  ({ combatants, blocked: [], walls: [], exits: [], bodies: [], seen: null, origin: [0, 0], width: 8, height: 8, movement_left: {}, declarations: {} }) as unknown as Field;
const turn = (id: string, from: [number, number], moves: [number, number][], attacks: string[] = []) =>
  ({
    character_id: id,
    magic: [],
    attacks: attacks.map((target_id) => ({ kind: "melee", target_id, weapon_id: "club" })),
    pass_through: [],
    moves: moves.map((square) => ({ square, via: from, hazards: [], cost: 1 })),
  }) as unknown as Turn;
const party = [
  { id: "pc", class_id: "fighter", kind: "player" },
  { id: "mage", class_id: "magic_user", kind: "player" },
  { id: "maud", class_id: "normal_human", kind: "retainer" },
] as unknown as PlayerView["party"];
const none = null as unknown as BxApi;

describe("a porter in a fight", () => {
  const quick = async (t: Field, p: Turn) => (await quickTurn(none, "s", t, p, party)).command;

  it("stays put out of reach, backs away from a foe, and strikes only when cornered", async () => {
    const far = field(at("pc", "party", [1, 0]), at("maud", "party", [0, 0]), at("foe", "monsters", [4, 0]));
    expect(await quick(far, turn("maud", [0, 0], [[0, 1]]))).toMatchObject({ command_type: "end_tactical_turn" });
    const near = field(at("pc", "party", [5, 5]), at("maud", "party", [2, 2]), at("foe", "monsters", [3, 2]));
    expect(await quick(near, turn("maud", [2, 2], [[2, 1], [1, 2]], ["foe"]))).toMatchObject({ command_type: "move_combatant", path: [[2, 2], [1, 2]] }); // prettier-ignore
    expect(await quick(near, turn("maud", [2, 2], [[2, 1]], ["foe"]))).toMatchObject({ action: { action: "attack", targets: ["foe"] } });
  });

  it("fights when nobody else is left, and doesn't count as someone for a mage to stand behind", () => {
    const alone = field(at("pc", "party", [5, 5], false), at("maud", "party", [0, 0]), at("foe", "monsters", [3, 0]));
    expect(shelters(alone, "maud", party)).toBe(false);
    const two = field(at("mage", "party", [0, 1]), at("maud", "party", [0, 0]), at("foe", "monsters", [3, 0]));
    expect(shelters(two, "maud", party)).toBe(true);
    expect(holdsBack(two, "mage", party)).toBe(false);
  });
});

describe("the marching order", () => {
  const line = (...classes: string[]) => ({ party: classes.map((class_id, i) => ({ id: `${i}`, class_id, kind: i < 6 ? ("player_character" as const) : ("retainer" as const) })) });
  const six = ["fighter", "dwarf", "cleric", "thief", "elf", "magic_user"];
  it.each([
    ["fighter", 2],
    ["cleric", 3],
    ["thief", 5],
    ["normal_human", null],
  ])("puts a hired %s in their place and moves nobody else past another", (class_id, place) => {
    const order = inLine(line(...six, class_id!), "6");
    expect(order?.indexOf("6") ?? null).toBe(place);
    if (order) expect(order.filter((id) => id !== "6")).toEqual(["0", "1", "2", "3", "4", "5"]);
  });

  it("has a hired thief or healer bring up the rear behind a porter, whoever is hired first", () => {
    expect(inLine(line(...six, "cleric", "normal_human"), "7")).toEqual(["0", "1", "2", "3", "4", "5", "7", "6"]);
    expect(inLine(line(...six, "normal_human", "thief"), "7")).toBeNull();
    // A fighter's place is in front, porter or no porter.
    expect(inLine(line(...six, "normal_human", "fighter"), "7")).toEqual(["0", "1", "7", "2", "3", "4", "5", "6"]);
  });
});

it("a hired healer offers a cure to someone badly hurt beside them, and to nobody else", () => {
  const t = field(at("h", "party", [1, 1]), at("a", "party", [1, 2]), at("b", "party", [5, 5]), at("foe", "monsters", [3, 1]));
  const hp = (a: number, b: number) => [{ id: "h", current_hp: 6, max_hp: 6 }, { id: "a", current_hp: a, max_hp: 8 }, { id: "b", current_hp: b, max_hp: 8 }]; // prettier-ignore
  const cure = [{ spell_id: "cure_light_wounds", reversed: false }];
  expect(healingOffer(t, "h", cure, hp(4, 8))).toBe("cure_light_wounds");
  expect(healingOffer(t, "h", cure, hp(5, 1))).toBeNull();
  expect(healingOffer(t, "h", [{ spell_id: "cure_light_wounds", reversed: true }], hp(1, 1))).toBeNull();
  expect(healingOffer(t, "h", [], hp(1, 1))).toBeNull();
});

/** Six characters, a hired healer of level 2 and a porter, about to meet goblins. */
async function skirmish(seed: number) {
  const { api } = await bootNodeEngine();
  const s = await api.call("create_session", { body: { adventure_id: "builtin-barrow", character_ids: await premadeParty(api, SIX), seed, ruleset: rulesetFor(null) } as never });
  const path = { session_id: s.id };
  const view = () => api.call("get_player_view", { path });
  const boss = (await view()).party[0]!.id;
  const [, priest, , bearer] = await board(api, s.id, await view());
  const healer = await hire(api, s.id, priest!.doc, boss, priest!.terms);
  const maud = await hire(api, s.id, bearer!.doc, boss, bearer!.terms);
  const send = async (body: object) => {
    const out = await api.call("send_command", { path, body: body as AnyCommand, query: { include: "view" } });
    expect(out.accepted, JSON.stringify([body, out.rejections])).toBe(true);
    return out.view!;
  };
  const referee = async (body: object) => {
    const { outcome } = await sendAsReferee(api, s.id, { source: null, ...body } as unknown as AnyCommand);
    expect(outcome.accepted, JSON.stringify([body, outcome.rejections])).toBe(true);
  };
  return { api, path, view, send, referee, healer, maud, sid: s.id };
}
const goblins = (n: number) => ({
  command_type: "spawn_monsters",
  template_id: "goblin",
  count_dice: null,
  count_fixed: n,
  distance_feet: 20,
  stance: "hostile",
  aware: true,
  party_aware: true,
  stance_fixed: true,
});

it("on the engine: the healer's cure lands on the worst hurt, and the porter never goes looking for a foe", async () => {
  const g = await skirmish(4);
  await g.send({ command_type: "enter_dungeon", dungeon_id: "barrow" });
  await g.referee(goblins(3));
  let v = await g.view();
  if (v.mode === "encounter") v = await g.send({ command_type: "engage_battle" });
  // Room for all eight, three abreast.
  const rows = [".........", "...MMM...", ".........", ".........", ".........", ".........", "....@....", ".........", ".........", "........."];
  const laid = await sendAsReferee(g.api, g.sid, setBattlefieldCommand(compileSetPiece({ rows })));
  expect(laid.outcome.accepted).toBe(true);
  v = await g.view();
  expect(tacticalOf(v)!.waiting).toEqual([]);
  const healer = v.party.find((m) => m.id === g.healer)!;
  expect(healer.memorized_spells.map((x) => x.spell_id)).toContain("cure_light_wounds");
  await g.referee({ command_type: "damage_member", character_id: g.healer, amount: healer.max_hp - 1, amount_dice: null, element: null, destructive: false });
  v = await g.view();
  const members = (await g.api.call("preview_tactical_round", { path: g.path })).members;
  const offer = healingOffer(tacticalOf(v)!, g.healer, members.find((o) => o.character_id === g.healer)!.spells, v.party);
  expect(offer).toBe("cure_light_wounds");
  v = await g.send({ command_type: "declare_tactical_round", declarations: [{ character_id: g.healer, spell_id: offer }] });

  let healed = false;
  let porterActs = 0;
  for (let n = 0; tacticalOf(v) && n < 300; n++) {
    const t = tacticalOf(v)!;
    const first = !healed && t.round_open && t.acting.includes(g.healer) ? g.healer : undefined;
    const before = v.party.find((m) => m.id === g.healer)!.current_hp;
    const cmd = (await quickPartyCommand(g.api, g.sid, v, first))! as unknown as { character_id?: string; action?: { character_id: string; action: string; spell_id?: string; targets: string[] } };
    if (cmd.action?.character_id === g.maud && cmd.action.action === "attack") {
      const p = await turnPreview(g.api, g.sid, g.maud, t);
      expect(p.attacks.length).toBeGreaterThan(0);
    }
    if ((cmd.character_id ?? cmd.action?.character_id) === g.maud) porterActs++;
    v = await g.send(cmd);
    if (cmd.action?.spell_id === "cure_light_wounds") {
      healed = true;
      expect(cmd.action.targets).toEqual([g.healer]);
      expect(v.party.find((m) => m.id === g.healer)!.current_hp).toBeGreaterThan(before);
    }
  }
  expect(healed).toBe(true);
  expect(porterActs).toBeGreaterThan(0);
  expect(tacticalOf(v)).toBeNull();
}, 120_000);
