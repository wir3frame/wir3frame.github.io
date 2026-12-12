// Set pieces (src/module/setpiece.ts, src/game/setpieces.ts): a keyed encounter's hand-made
// battlefield. Drawn as text, it is checked for the author, and in play it is sent with osrlib's
// `set_battlefield` when the encounter opens. The Sunstone's Gorrash fight is the first: the party
// walks into the sanctum, and the battle is fought on the hand-made field, with its pillars, altar
// and statues blocking the way.
import { describe, expect, it } from "vitest";
import type { AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import { compileSetPiece, type SetPiece, setPieceFromCells, setPieceProblems } from "../src/module/setpiece";
import { sendAsReferee } from "../src/module/runtime";
import { validateSidecar } from "../src/module/sidecar";
import { SetPieces } from "../src/game/setpieces";
import { buildSunstone } from "../src/game/adventures/sunstone-source";
import { monsterFamilies, setPiecePicture } from "../src/editor/setpiece-iso";
import { laySetPieces } from "../src/editor/level-iso";
import { closeSetPieceCells, LARGE_PROPS, levelSetPieces, reopenSetPieceCells } from "../src/module/setpiece-place";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { unpack } from "../src/module/bxmod";
import type { Game } from "../src/game/store";
import { tacticalOf } from "../src/game/tactical";
import { bootNodeEngine } from "./node-engine";
import { premadeParty } from "./premade-party";

const SMALL: SetPiece = { rows: ["#####", "#@.M#", "#.P.#", "#>..#"] };

async function sunstone(api: BxApi) {
  const monster = async (id: string) => (await api.call("get_monster", { path: { monster_id: id } })) as unknown as Record<string, unknown>;
  const gear = (await api.call("get_equipment_item", { path: { item_id: "crowbar" } })) as unknown as Record<string, unknown>;
  return buildSunstone({ goblin: await monster("goblin"), acolyte: await monster("acolyte"), ogre: await monster("ogre"), gear });
}

describe("a set piece", () => {
  it("is drawn as text, one character per square", () => {
    expect(setPieceProblems(SMALL)).toEqual([]);
    const c = compileSetPiece(SMALL);
    expect(c.battlefield).toMatchObject({ width: 5, height: 4, origin: [0, 0] });
    expect(c.party_anchor).toEqual([1, 1]);
    expect(c.monster_anchor).toEqual([3, 1]);
    expect(c.battlefield.blocked).toContainEqual([2, 2]);
    expect(c.battlefield.blocked).toContainEqual([0, 0]);
    expect(c.battlefield.exits).toEqual(["1,4:north"]);
    expect(c.props).toEqual([{ square: [2, 2], kind: "pillar" }]);
  });

  it("starts from a room's cells in the editor", () => {
    // An L-shaped room: three cells, each two squares by two, in a border of rock.
    const sp = setPieceFromCells([
      [4, 4],
      [5, 4],
      [4, 5],
    ]);
    expect(sp.rows).toEqual(["######", "#....#", "#.M..#", "#..###", "#.@###", "######"]);
    expect(setPieceProblems(sp)).toEqual([]);
  });

  it("tells the author what's wrong with one", () => {
    expect(setPieceProblems({ rows: [] })).toEqual(["Draw the field: one line of text per row of squares."]);
    expect(setPieceProblems({ rows: ["@.M", "..."] })).toEqual([]);
    expect(setPieceProblems({ rows: ["@.M", ".."] })[0]).toMatch(/Row 2 is 2 squares wide/);
    expect(setPieceProblems({ rows: ["@.Mx"] })[0]).toMatch(/Unknown character: "x"/);
    expect(setPieceProblems({ rows: ["..M"] })[0]).toMatch(/one "@"/);
    expect(setPieceProblems({ rows: ["@M", "MM"] })[0]).toMatch(/one "M" \(there are 3\)/);
    expect(setPieceProblems({ rows: ["@#M"] })[0]).toMatch(/can't reach each other/);
    expect(setPieceProblems({ rows: ["@..", ".>.", "..M"] })[0]).toMatch(/isn't on the field's edge/);
    expect(setPieceProblems({ rows: [".".repeat(129).replace(/^./, "@").replace(/.$/, "M")] })[0]).toMatch(/at most 128/);
  });

  it("is checked in the sidecar against the adventure", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = await sunstone(api);
    expect(validateSidecar(bx, doc).filter((i) => i.path.startsWith("set_pieces"))).toEqual([]);
    const broken = { ...bx, set_pieces: { "greymantle:3:sanctum": { rows: ["@#M"] }, "greymantle:3:nowhere": SMALL, "greymantle:3:treasury": SMALL } };
    const issues = validateSidecar(broken, doc).map((i) => `${i.level} ${i.path}: ${i.message}`);
    expect(issues).toContain("error set_pieces.greymantle:3:sanctum: The party and the monsters can't reach each other: open a way between them.");
    expect(issues).toContain('error set_pieces.greymantle:3:nowhere: No area "nowhere" on greymantle level 3.');
    // A room with no fight can still have a set piece, for its things in the 3D view.
    expect(issues.filter((i) => i.includes("treasury"))).toEqual([]);
  }, 120000);
});

describe("the editor's iso preview of a set piece", () => {
  it("draws the open squares as floor, rock as rock, the props, the exits, and figures round each anchor", () => {
    const sp: SetPiece = { rows: ["#######", "#P.M..#", "#..,..#", "#.@...#", "###>###"] };
    const pic = setPiecePicture(sp, 4, 3);
    const has = (list: readonly (readonly [number, number])[], x: number, y: number) => list.some((s) => s[0] === x && s[1] === y);
    expect(has(pic.field.floor, 3, 1)).toBe(true);
    expect(has(pic.field.floor, 0, 0)).toBe(false);
    expect(has(pic.field.blocked!, 1, 1)).toBe(true);
    expect(pic.field.props).toEqual(
      expect.arrayContaining([
        { square: [1, 1], kind: "pillar" },
        { square: [3, 2], kind: "rubble" },
      ]),
    );
    // A way out off the south edge, as osrlib keys it: the north side of the square beyond the field.
    expect(pic.field.exits).toEqual([{ square: [3, 5], side: "north" }]);
    expect(pic.marks).toEqual([{ square: [3, 4], cls: "exit" }]);
    // The party round its anchor, the monsters round theirs, on open squares, none sharing.
    expect(pic.party[0]).toEqual([2, 3]);
    expect(pic.monsters[0]).toEqual([3, 1]);
    expect(pic.party).toHaveLength(4);
    expect(pic.monsters).toHaveLength(3);
    const all = [...pic.party, ...pic.monsters].map((s) => `${s[0]},${s[1]}`);
    expect(new Set(all).size).toBe(all.length);
    for (const s of [...pic.party, ...pic.monsters]) expect(has(pic.field.floor, s[0], s[1]), `${s}`).toBe(true);
  });

  it("stands the encounter's monsters up: fixed counts as they are, dice as two, eight at most", () => {
    const fam = (id: string) => (id === "boss-copy" ? "ogre" : id);
    expect(
      monsterFamilies(
        [
          { template_id: "boss-copy", count_fixed: 1 },
          { template_id: "skeleton", count_fixed: 2 },
        ],
        fam,
      ),
    ).toEqual(["ogre", "skeleton", "skeleton"]);
    expect(monsterFamilies([{ template_id: "goblin", count_fixed: null }], fam)).toEqual(["goblin", "goblin"]);
    expect(monsterFamilies([{ template_id: "giant_rat", count_fixed: 20 }], fam)).toHaveLength(8);
  });
});

describe("the editor's iso preview of a whole level", () => {
  it("lays each set piece's rock and props over its room, as the piece was drawn from the room", () => {
    // A room of cells 2,1 and 3,1: squares 4..7 by 2..3. Its set piece, drawn from it, has a border of rock.
    const cells: [number, number][] = [
      [2, 1],
      [3, 1],
    ];
    const piece = { rows: ["######", "#P.,@#", "#.MA.#", "######"] };
    const floor: [number, number][] = [];
    for (let y = 0; y < 6; y++) for (let x = 0; x < 10; x++) floor.push([x, y]);
    const field = laySetPieces({ floor }, [{ cells, piece }]);
    // The pillar is at the room's top-left square, the altar in its bottom row; both block.
    expect(field.blocked).toEqual([
      [4, 2],
      [6, 3],
    ]);
    expect(field.props).toEqual([
      { square: [4, 2], kind: "pillar" },
      { square: [6, 2], kind: "rubble" },
      { square: [6, 3], kind: "altar" },
    ]);
    expect(field.floor).not.toContainEqual([4, 2]);
    // The piece's rock border falls outside the room, so the map's floor there is left as it is.
    expect(field.floor).toContainEqual([3, 2]);
    expect(field.floor).toContainEqual([4, 1]);
  });

  it("centres a hand-drawn piece on its room, and leaves the rock round its edge to the map's walls", () => {
    // A piece drawn by hand, as Gharak's hall in Blackspur first was: 20 squares by 10, rock only along
    // the top and bottom, in a room of 8 by 5 cells (16 by 10 squares).
    const rows = [
      "####################",
      "#S..B...%%...B...S##",
      ">......,M,.........#",
      "#..P....~~....P....#",
      "#..................#",
      "#..P..........P...@>",
      "#.......,..........>",
      "#..P....%.....P....#",
      "#S................S#",
      "####################",
    ];
    const cells: [number, number][] = [];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) cells.push([x, y]);
    const floor: [number, number][] = cells.flatMap(
      ([x, y]) =>
        [
          [x * 2, y * 2],
          [x * 2 + 1, y * 2],
          [x * 2, y * 2 + 1],
          [x * 2 + 1, y * 2 + 1],
        ] as [number, number][],
    );
    const field = laySetPieces({ floor }, [{ cells, piece: { rows } }]);
    // No rock along any side of the room: only the pillars, statues and braziers block.
    const kinds = new Map(field.props!.map((p) => [p.square.join(","), p.kind]));
    for (const s of field.blocked!) expect(["pillar", "statue", "brazier"]).toContain(kinds.get(s.join(",")));
    expect(field.floor.filter(([, y]) => y === 9)).toHaveLength(16);
    // The open ground (8 rows by 20) is centred: the piece's row 1 on the room's row 1, two columns in.
    expect(kinds.get("1,3")).toBe("pillar");
    expect(kinds.get("2,1")).toBe("brazier");
    expect(field.props!.filter((p) => p.kind === "pillar")).toHaveLength(6);
  });

  it("draws nothing for a set piece with problems", () => {
    const cells: [number, number][] = [[2, 1]];
    const floor: [number, number][] = [[4, 2]];
    expect(laySetPieces({ floor }, [{ cells, piece: { rows: ["#P#"] } }]).blocked).toEqual([]);
  });
});

describe("a set piece's things while exploring", () => {
  const read = (name: string) => unpack(readFileSync(fileURLToPath(new URL(`../src/game/adventures/${name}.bxmod.json`, import.meta.url)), "utf8"));

  it("close the cells they stand in, but not one with a door, or one whose closing cuts off another", () => {
    const { adventure, bx } = read("blackspur");
    const d = adventure.payload.dungeons[0]!;
    const sp = levelSetPieces(d.levels[0]!, d.id, bx);
    // Gharak's hall: the corner statues, the braziers, and the pillars, but not the two pillars in the
    // doors' row, each of which would shut in the cell between it, a statue and a brazier.
    const hall = new Set(d.levels[0]!.areas.find((a) => a.id === "warlord-hall")!.cells.map(([x, y]) => `${x},${y}`));
    expect([...sp.closed].filter((c) => hall.has(c)).sort()).toEqual(["12,1", "13,3", "13,5", "14,1", "14,5", "7,1", "7,5", "8,3", "8,5", "9,1"]);
    expect(sp.closed.has("7,2") || sp.closed.has("14,2")).toBe(false);
    // Each closed cell is walled off from the rest of the room.
    for (const k of sp.walls) expect(k).toMatch(/^\d+,\d+:(north|west)$/);
    expect(sp.walls.size).toBeGreaterThan(sp.closed.size);
    // Twelve large things, all inside the hall.
    expect(sp.props.filter((p) => ["pillar", "statue", "brazier"].includes(p.kind) && hall.has(`${Math.floor(p.square[0] / 2)},${Math.floor(p.square[1] / 2)}`))).toHaveLength(12);
  });

  it("furnish every room of the Iron Teeth's hold, and every large thing outside Gharak's hall closes its cell", () => {
    const { adventure, bx } = read("blackspur");
    const d = adventure.payload.dungeons[0]!;
    const l = d.levels[0]!;
    const sp = levelSetPieces(l, d.id, bx);
    expect([...sp.rooms].sort()).toEqual(l.areas.map((a) => a.id).sort());
    const cellOf = (s: readonly [number, number]) => `${Math.floor(s[0] / 2)},${Math.floor(s[1] / 2)}`;
    const large = new Set(sp.props.filter((p) => LARGE_PROPS.has(p.kind)).map((p) => cellOf(p.square)));
    // The two pillars in the hall's doors' row are left open, so no cell is shut in.
    expect([...large].filter((c) => !sp.closed.has(c)).sort()).toEqual(["13,2", "8,2"]);
    // What each room is for: the forge's hearth and anvil, the mess's tables, the larder's barrels.
    const kindsIn = (id: string) => {
      const cells = new Set(l.areas.find((a) => a.id === id)!.cells.map(([x, y]) => `${x},${y}`));
      return new Set(sp.props.filter((p) => cells.has(cellOf(p.square))).map((p) => p.kind));
    };
    expect([...kindsIn("forge")]).toEqual(expect.arrayContaining(["hearth", "anvil", "barrel"]));
    expect([...kindsIn("mess")]).toEqual(expect.arrayContaining(["hearth", "table"]));
    expect([...kindsIn("larder")]).toEqual(expect.arrayContaining(["barrel", "crate"]));
    expect([...kindsIn("muster-hall")]).toEqual(expect.arrayContaining(["mat", "crate"]));
    expect([...kindsIn("war-shrine")]).toEqual(expect.arrayContaining(["altar", "statue", "brazier"]));
  });

  it("leave open a cell the sidecar needs the party to stand in", () => {
    const { adventure, bx } = read("blackspur");
    const d = adventure.payload.dungeons[0]!;
    const withEvent = { ...bx!, events: [...(bx!.events ?? []), { id: "probe", trigger: { on: "cell" as const, dungeon: d.id, level: 1, x: 8, y: 3 }, steps: [] }] };
    expect(levelSetPieces(d.levels[0]!, d.id, withEvent).closed.has("8,3")).toBe(false);
    expect(levelSetPieces(d.levels[0]!, d.id, bx).closed.has("8,3")).toBe(true);
  });

  it("furnish every room of the Sunstone, and every large thing outside Gorrash's sanctum closes its cell", () => {
    const { adventure, bx } = read("sunstone");
    const d = adventure.payload.dungeons[0]!;
    const cellOf = (s: readonly [number, number]) => `${Math.floor(s[0] / 2)},${Math.floor(s[1] / 2)}`;
    const kinds: Record<string, Set<string>> = {};
    for (const l of d.levels) {
      const sp = levelSetPieces(l, d.id, bx);
      expect([...sp.rooms].sort(), `level ${l.number}`).toEqual(l.areas.map((a) => a.id).sort());
      const sanctum = new Set((l.areas.find((a) => a.id === "sanctum")?.cells ?? []).map(([x, y]) => `${x},${y}`));
      const open = sp.props.filter((p) => LARGE_PROPS.has(p.kind) && !sp.closed.has(cellOf(p.square)) && !sanctum.has(cellOf(p.square)));
      expect(open, `level ${l.number}`).toEqual([]);
      for (const a of l.areas) {
        const cells = new Set(a.cells.map(([x, y]) => `${x},${y}`));
        kinds[a.id] = new Set(sp.props.filter((p) => cells.has(cellOf(p.square))).map((p) => p.kind));
      }
    }
    expect([...kinds["fungus-grotto"]!]).toContain("mushroom");
    expect([...kinds["web-shaft"]!]).toContain("web");
    expect([...kinds["crypt"]!]).toContain("altar");
    expect([...kinds["gnoll-camp"]!]).toEqual(expect.arrayContaining(["hearth", "mat"]));
    expect([...kinds["dwarf-shrine"]!]).toEqual(expect.arrayContaining(["anvil", "brazier"]));
  });

  it("are walled off in the adventure osrlib plays, and the author's map comes back unchanged", () => {
    for (const name of ["blackspur", "sunstone"]) {
      const { adventure, bx } = read(name);
      const played = closeSetPieceCells(adventure, bx);
      expect(JSON.stringify(played)).not.toEqual(JSON.stringify(adventure));
      expect(reopenSetPieceCells(played, bx), name).toEqual(adventure);
      // The same cells come out of the played adventure as the author's.
      for (const d of adventure.payload.dungeons)
        for (const [i, l] of d.levels.entries()) expect([...levelSetPieces(played.payload.dungeons.find((x) => x.id === d.id)!.levels[i]!, d.id, bx).closed]).toEqual([...levelSetPieces(l, d.id, bx).closed]);
    }
  });
});

describe("Gorrash's set piece", () => {
  it("is the field the battle in the sanctum is fought on", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = await sunstone(api);
    const info = await api.call("upload_adventure", { body: doc as unknown as Record<string, unknown>, role: "referee" });
    const character_ids = await premadeParty(api);
    const s = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 5, ruleset: bx.ruleset }, role: "referee" });
    const path = { session_id: s.id };
    let view: PlayerView = await api.call("get_player_view", { path });
    // Just enough of the store for the set pieces: the view, the session, and referee commands.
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
    const pieces = new SetPieces(game, () => bx);
    const send = async (c: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, body: c as AnyCommand, query: { include: "view" } });
      expect(o.accepted, `${String(c.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
      view = o.view!;
      await pieces.update();
    };

    // Outside the sanctum's door, unlocked: step in, and Gorrash is waiting.
    await send({ command_type: "enter_dungeon", dungeon_id: "greymantle" });
    for (const c of [
      { command_type: "place_party", location: { kind: "dungeon", dungeon_id: "greymantle", level_number: 3, position: [11, 8], facing: "north" } },
      {
        command_type: "set_door_state",
        dungeon_id: "greymantle",
        level_number: 3,
        x: 11,
        y: 8,
        direction: "north",
        open: true,
        wedged: null,
        discovered: true,
        unlocked: true,
        held_turns: null,
        hold_caster_level: null,
        wizard_lock_level: null,
      },
    ])
      await game.referee({ source: null, ...c } as AnyCommand);
    // A torch, to see by.
    const first = view.party[0]!.id;
    for (const item_id of ["torch", "tinder_box"]) await game.referee({ command_type: "grant_item", source: null, character_id: first, item_id, quantity: 1, spell_ids: [] } as unknown as AnyCommand);
    await send({ command_type: "light_source", character_id: first, item_id: "torch", until_lit: true });
    expect(pieces.active).toBeNull();
    await send({ command_type: "move_party", direction: "north" });
    expect(["encounter", "tactical"]).toContain(view.mode);
    expect(pieces.active?.ref).toBe("greymantle:3:sanctum");
    const rv = (await api.call("get_referee_view", { path, role: "referee" })) as unknown as { encounter: { supplied_field: { battlefield: { width: number; height: number } } | null } };
    expect(rv.encounter.supplied_field?.battlefield).toMatchObject({ width: 20, height: 14 });

    // The battle opens on the hand-made field: 20 by 14 squares, the party at the south door.
    if (view.mode === "encounter") await send({ command_type: "engage_battle" });
    const t = tacticalOf(view)!;
    expect(t).toBeTruthy();
    expect([t.width, t.height]).toEqual([20, 14]);
    const piece = compileSetPiece(bx.set_pieces!["greymantle:3:sanctum"]!);
    expect(new Set(t.blocked.map((q) => q.join(",")))).toEqual(new Set(piece.battlefield.blocked.map((q) => q.join(","))));
    const party = t.combatants.filter((c) => c.side === "party");
    // Gorrash and his skeletons gather round the altar, 40 feet off: past the torch's light, so the
    // referee's view says where.
    const grid = ((await api.call("get_referee_view", { path, role: "referee" })) as unknown as { battle: { grid: { positions: Record<string, { square: [number, number] }> } } }).battle.grid;
    const monsters = Object.entries(grid.positions)
      .filter(([id]) => !party.some((c) => c.id === id))
      .map(([id, p]) => ({ id, square: p.square }));
    expect(party.length).toBe(character_ids.length);
    expect(monsters.length).toBe(3);
    for (const c of party) expect(c.square[1], `${c.id} at ${c.square}`).toBeGreaterThanOrEqual(9);
    for (const c of monsters) expect(c.square[1], `${c.id} at ${c.square}`).toBeLessThanOrEqual(7);
    // Asked again in the same encounter, nothing is sent twice.
    await pieces.update();
    expect(pieces.active?.ref).toBe("greymantle:3:sanctum");
  }, 180000);
});
