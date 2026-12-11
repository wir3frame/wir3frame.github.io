// Phase 8's checkpoint: a module comparable to a short Unlimited Adventures adventure, built only
// with what the editor's panels call. It has a town with services, temple prices, travel time and
// rumours; NPCs, one with an imported picture; a dialog tree, a password door and a Who Tries;
// osrlib triggers and a quest that ends the adventure; and a custom monster, item and spell, with
// module art. It round-trips through bxapi (upload, then download, byte for byte) and the .bxmod
// format, and plays to victory.
import { describe, expect, it } from "vitest";
import { cleanSvg } from "../src/art/sanitize";
import { quickPartyCommand, rulesetFor } from "../src/game/tactical";
import { SIX, premadeParty } from "./premade-party";
import type { AdventureDocument, AnyCommand, BxApi, PlayerView } from "../src/engine/api";
import type { QuestSpec, TriggerSpec } from "../src/engine/bxapi";
import { addLevel, addStairs, blankAdventure, carve, customCopy, newArea, paintEdge, payloadOf } from "../src/editor/model";
import { emptySidecar, pack, unpack } from "../src/module/bxmod";
import { type EventUI, EventRuntime, type Page, sendAsReferee } from "../src/module/runtime";
import { type Sidecar, validateSidecar } from "../src/module/sidecar";
import { bootNodeEngine } from "./node-engine";

const body = (doc: AdventureDocument) => doc as unknown as Record<string, unknown>;

const MONK_SVG = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" onload="steal()">
  <script>steal()</script>
  <defs><radialGradient id="glow"><stop offset="0" stop-color="#bfe8ff"/><stop offset="1" stop-color="#2a4a6a" stop-opacity="0"/></radialGradient></defs>
  <circle cx="32" cy="30" r="28" fill="url(#glow)"/><path d="M20 60 Q32 10 44 60 Z" fill="#9fc6dd" opacity=".8"/>
  <image href="https://example.com/beacon.png"/></svg>`;
const RELIC_SVG = `<svg viewBox="0 0 48 48"><rect x="12" y="10" width="24" height="30" rx="4" fill="#d8dde8"/><path d="M24 14 V36 M16 22 H32" stroke="#8a6a2a" stroke-width="3"/></svg>`;

/** The Sunken Shrine, built with editor functions and the databases' custom copies. */
async function sunkenShrine(api: BxApi): Promise<{ doc: AdventureDocument; bx: Sidecar }> {
  const doc = blankAdventure("The Sunken Shrine");
  const p = payloadOf(doc);
  p.description = "A drowned shrine below Marrowby, and the relic stolen from it.";
  p.hooks = ["The abbess of Marrowby wants the shrine's relic back."];

  // Databases: a custom monster, item and spell, each a copy of a built-in one.
  const skeleton = await api.call("get_monster", { path: { monster_id: "skeleton" } });
  const guardian = customCopy("monsters", doc, skeleton as unknown as Record<string, unknown>, "Shrine Guardian") as unknown as typeof skeleton;
  // Renaming in the Databases form sets the names players read, too.
  guardian.display_name = "shrine guardian";
  guardian.display_name_plural = "shrine guardians";
  guardian.xp = 25;
  guardian.intro = "Bones in rusted mail, bound to the shrine.";
  const gear = await api.call("list_equipment", { query: { item_type: "gear", limit: 1 } });
  const base = await api.call("get_equipment_item", { path: { item_id: gear.items[0]!.id } });
  const relic = customCopy("items", doc, base as unknown as Record<string, unknown>, "Silver Reliquary") as { id: string; cost_gp: number };
  relic.cost_gp = 300;
  const lights = await api.call("list_spells", { query: { q: "light", limit: 1 } });
  const light = await api.call("get_spell", { path: { spell_id: lights.items[0]!.id } });
  customCopy("spells", doc, light as unknown as Record<string, unknown>, "Shrine Light");

  // The town: services, temple prices, travel.
  p.town.name = "Marrowby";
  p.town.description = "Fishing huts, a chapel and a tavern on stilts.";
  p.town.services = ["equipment", "temple healing", "ferry"];
  p.town.healing_prices = { cure_light_wounds: 15, raise_dead: 0 };

  // The dungeon. Level 1: the stair down from the bank, the nave, a sealed door, the alcove.
  const d = p.dungeons[0]!;
  d.name = "The Sunken Shrine";
  p.town.travel_turns[d.id] = 2;
  const l1 = d.levels[0]!;
  l1.name = "The nave";
  l1.entrance = [0, 1];
  carve(l1, [[0, 1], [1, 1], [2, 1]]);
  paintEdge(l1, 2, 1, "east", "door");
  const nave = newArea(l1, "Nave", [[3, 0], [4, 0], [5, 0], [3, 1], [4, 1], [5, 1], [3, 2], [4, 2], [5, 2]]);
  nave.description = "Water to the ankles. A drowned altar.";
  paintEdge(l1, 5, 1, "east", "locked");
  newArea(l1, "Alcove", [[6, 1]]);
  // Level 2: the crypt, with the guardian.
  const l2 = addLevel(d, 6, 6);
  l2.name = "The crypt";
  const crypt = newArea(l2, "Crypt", [[1, 1], [2, 1], [1, 2], [2, 2]]);
  crypt.encounter = { monsters: [{ template_id: guardian.id, count_fixed: 1, count_dice: null, hit_points: [1], leader_line: null }], alignment: null, aware: false, stance: null, hoard: false, carried_treasure: false, requires: null, party_aware: false, stance_fixed: false, distance_feet: null, in_lair: false };
  addStairs(d, 1, 6, 1, 2, 1, 1);

  // osrlib's triggers and quest (the Quests & triggers page).
  const triggers: TriggerSpec[] = [
    {
      id: "nave-seen",
      name: "The nave",
      when: { pattern_type: "area_entered", dungeon_id: d.id, level_number: 1, area_id: nave.id },
      conditions: [],
      repeatable: false,
      chance_in_six: null,
      consequences: [{ command_type: "set_flag", source: null, key: "nave.seen", value: true }],
      narrative: { refusal: "", success: "", fired: "The party is in the nave.", offer: "", progress: "", completion: "", journal: "Cold water closes over your boots.", guidance: "", speaker: "" },
    },
    {
      id: "relic-found",
      name: "The relic",
      when: { pattern_type: "monster_defeated", template_id: guardian.id, outcome: null },
      conditions: [],
      repeatable: false,
      chance_in_six: null,
      consequences: [{ command_type: "grant_item", source: null, character_id: "@first", item_id: relic.id, quantity: 1, spell_ids: [] }],
      narrative: { refusal: "", success: "", fired: "", offer: "", progress: "", completion: "", journal: "Among the bones lies a silver reliquary.", guidance: "", speaker: "" },
    },
  ];
  p.triggers.push(...triggers);
  const quest: QuestSpec = {
    id: "stolen-relic",
    name: "The Stolen Relic",
    activation: { pattern: { pattern_type: "flag_set", key: "quest.accepted", value: true }, conditions: [] },
    objectives: [
      { id: "guardian", name: "Defeat the shrine's guardian", when: { pattern: { pattern_type: "monster_defeated", template_id: guardian.id, outcome: null }, conditions: [] }, hidden: false, reveal_when: null, narrative: null },
      {
        id: "home",
        name: "Bring the reliquary to Marrowby",
        when: { pattern: { pattern_type: "town_entered" }, conditions: [{ condition_type: "has_item", item_id: relic.id, consumes: false, negate: false }] },
        hidden: false,
        reveal_when: null,
        narrative: null,
      },
    ],
    rewards: [{ command_type: "award_xp", source: null, character_id: "@party", amount: 100 }],
    completion: "all",
    concludes_adventure: true,
    narrative: { refusal: "", success: "", fired: "", offer: "Find the shrine's relic.", progress: "", completion: "The abbess weeps over the reliquary.", journal: "", guidance: "", speaker: "" },
  };
  p.quests.push(quest);

  // The sidecar: people, events, rumours and art (Events, Town and Art pages).
  const bx = emptySidecar(p.name);
  bx.start_text = "Rain on the marsh. Marrowby's chapel bell is silent.";
  bx.svgs = { monk: cleanSvg(MONK_SVG, "monk-"), relic: cleanSvg(RELIC_SVG, "relic-") };
  bx.npcs = { abbess: { name: "Abbess Wynn", portrait: { class_id: "cleric", female: true } }, monk: { name: "The Drowned Monk", portrait: { svg: "monk" } } };
  bx.rumours = [{ text: "The abbess pays well for lost things." }, { text: "The old monks' word was 'marrow'.", flag: { key: "rumour.word", value: true } }];
  bx.art = { monsters: { [guardian.family_id]: "skeleton" }, items: { [relic.id]: "svg:relic" }, areas: { [`${d.id}:1:${nave.id}`]: "svg:monk", [`${d.id}:2:${crypt.id}`]: `monster:${guardian.family_id}` } };
  bx.events = [
    {
      id: "abbess",
      name: "The abbess",
      trigger: { on: "action", label: "Visit the abbess", where: "town" },
      conditions: [{ flag: "quest.accepted", set: true, not: true }],
      repeatable: true,
      steps: [
        {
          do: "ask",
          npc: "abbess",
          text: "Thieves took our reliquary into the shrine. Will you bring it back?",
          choices: [
            { label: "We'll find it.", steps: [{ do: "flag", key: "quest.accepted", value: true }, { do: "journal", npc: "abbess", text: "The abbess asked us to recover the reliquary." }] },
            { label: "What's down there?", if: [{ flag: "rumour.word", set: true }], steps: [{ do: "say", npc: "abbess", text: "You know the word already. Good." }] },
            { label: "Not now.", steps: [{ do: "end" }] },
          ],
        },
      ],
    },
    { id: "nave-ghost", name: "The monk", trigger: { on: "area", dungeon: d.id, level: 1, area: nave.id }, steps: [{ do: "text", title: "The nave", text: "A pale light drifts over the altar.", pic: { svg: "monk" } }, { do: "say", npc: "monk", text: "Speak the word, and the way opens." }] },
    {
      id: "sealed-door",
      name: "The sealed door",
      trigger: { on: "action", label: "Speak at the sealed door", where: { dungeon: d.id, level: 1, area: nave.id } },
      conditions: [{ flag: "door.open", set: true, not: true }],
      repeatable: true,
      steps: [
        {
          do: "input",
          npc: "monk",
          text: "What is the word?",
          answers: [
            {
              match: ["marrow"],
              steps: [
                { do: "referee", command: { command_type: "set_door_state", source: null, dungeon_id: d.id, level_number: 1, x: 5, y: 1, direction: "east", open: true, wedged: null, discovered: true, unlocked: true, held_turns: null, hold_caster_level: null, wizard_lock_level: null } },
                { do: "flag", key: "door.open", value: true },
                { do: "text", text: "Stone grinds. The sealed door swings open." },
              ],
            },
          ],
          otherwise: [{ do: "text", text: "The light dims. Nothing happens." }],
        },
      ],
    },
    {
      id: "carvings",
      name: "The carvings",
      trigger: { on: "area", dungeon: d.id, level: 2, area: crypt.id },
      steps: [{ do: "who_tries", text: "Carvings cover the walls. Who studies them?", ability: "wis", success: [{ do: "referee", command: { command_type: "award_xp", source: null, character_id: "@chosen", amount: 50 } }, { do: "flag", key: "carvings.read", value: true }], failure: [{ do: "text", text: "The carvings mean nothing to you." }] }],
    },
  ];
  return { doc, bx };
}

class Player implements EventUI {
  pages: Page[] = [];
  prefer: string[] = [];
  answer = "marrow";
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
    return [...members].sort((a, b) => (b.scores as unknown as Record<string, number>).wis - (a.scores as unknown as Record<string, number>).wis)[0]!.id;
  }
  saw(re: RegExp) {
    return this.pages.some((p) => re.test(p.text));
  }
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

describe("the Phase 8 checkpoint: The Sunken Shrine", () => {
  it("validates, and round-trips through bxapi and the .bxmod format unchanged", async () => {
    const { api } = await bootNodeEngine();
    const { doc, bx } = await sunkenShrine(api);
    const check = await api.call("validate_adventure", { body: body(doc) });
    expect(check.valid, JSON.stringify(check).slice(0, 1200)).toBe(true);
    expect(check.unknown_fields).toEqual([]);
    expect(validateSidecar(bx, doc, await catalogs(api))).toEqual([]);
    // The imported SVG kept its drawing and lost its script, handler and outside image.
    expect(bx.svgs!.monk).toContain('fill="url(#monk-glow)"');
    expect(bx.svgs!.monk).not.toMatch(/script|onload|steal|example\.com|<image/);

    // bxapi: upload, then download the stored document. It's the same adventure, field for field,
    // so osr-editor (which reads and writes this same document) gets exactly what BX wrote.
    const info = await api.call("upload_adventure", { body: body(doc) });
    expect(info.unknown_fields).toEqual([]);
    const back = await api.call("get_adventure_document", { path: { adventure_id: info.id! } });
    expect(back.payload).toEqual(doc.payload);
    expect(back.kind).toBe(doc.kind);
    // The downloaded document validates again, and so does a .bxmod made from it.
    expect((await api.call("validate_adventure", { body: back as unknown as Record<string, unknown> })).valid).toBe(true);
    const mod = unpack(JSON.stringify(pack(back as AdventureDocument, bx)));
    expect(mod.adventure.payload).toEqual(doc.payload);
    expect(mod.bx).toEqual(bx);
    // "Export adventure.json" is the document alone: a plain osrlib file, read back with no sidecar.
    const plain = unpack(JSON.stringify(doc));
    expect(plain.bx).toBeNull();
    expect(plain.adventure.payload).toEqual(doc.payload);
  }, 120000);

  it("plays to victory", async () => {
    const { api: referee, player: api } = await bootNodeEngine();
    const { doc, bx } = await sunkenShrine(referee);
    const info = await api.call("upload_adventure", { body: body(doc), role: "referee" });
    const character_ids = await premadeParty(api, SIX);
    const session = await api.call("create_session", { body: { adventure_id: info.id!, character_ids, seed: 8, ruleset: rulesetFor(null) }, role: "referee" });
    const path = { session_id: session.id };
    let view = await api.call("get_player_view", { path });
    const log: string[] = [];
    const host = {
      api,
      sessionId: () => session.id,
      view: () => view,
      async referee(cmd: AnyCommand) {
        const r = await sendAsReferee(api, session.id, cmd);
        log.push(...r.messages);
        view = await api.call("get_player_view", { path });
        return r.outcome;
      },
      say: (t: string) => void log.push(t),
    };
    const ui = new Player();
    const rt = new EventRuntime(host, bx, ui);
    const send = async (b: Record<string, unknown>) => {
      const o = await api.call("send_command", { path, body: b as AnyCommand, query: { include: "view" } });
      expect(o.accepted, `${String(b.command_type)}: ${JSON.stringify(o.rejections)}`).toBe(true);
      log.push(...o.messages);
      view = o.view!;
      await rt.afterChange();
      return o;
    };
    const flags = async () => (await api.call("get_referee_view", { path, role: "referee" })).flags as Record<string, unknown>;
    const at = () => (view.location.position ?? []).join(",");
    const fight = async () => {
      for (let i = 0; i < 600 && (view.mode === "encounter" || view.mode === "tactical"); i++)
        await send(view.mode === "encounter" ? { command_type: "engage_battle" } : ((await quickPartyCommand(api, session.id, view))! as unknown as Record<string, unknown>));
    };

    // Town: the start text, the temple's prices and the services the town editor set.
    await rt.opened();
    expect(ui.saw(/Rain on the marsh/)).toBe(true);
    expect(view.town_services).toEqual(["equipment", "temple healing", "ferry"]);
    expect(view.town_healing_prices).toMatchObject({ cure_light_wounds: 15 });
    // The tavern's second rumour sets its flag, as the game's tavern does through the referee.
    await host.referee({ command_type: "set_flag", source: null, key: bx.rumours![1]!.flag!.key, value: true } as AnyCommand);
    // The abbess: the choice that needs the rumour shows, and accepting starts the osrlib quest.
    ui.prefer = ["We'll find it."];
    await rt.runAction("abbess");
    expect(ui.pages.at(-1)!.buttons).toEqual(["We'll find it.", "What's down there?", "Not now."]);
    expect(view.quests.map((q) => q.id)).toEqual(["stolen-relic"]);
    expect(view.journal.some((j) => j.speaker === "Abbess Wynn")).toBe(true);
    expect(rt.actions().map((a) => a.id)).toEqual([]);

    // The shrine: travel takes two turns each way. The nave: osrlib's trigger and the monk.
    const before = view.clock_rounds;
    await send({ command_type: "enter_dungeon", dungeon_id: "dungeon" });
    expect(view.clock_rounds - before).toBe(2 * 60);
    await send({ command_type: "move_party", direction: "east" });
    await send({ command_type: "move_party", direction: "east" });
    await send({ command_type: "open_door", direction: "east" });
    await send({ command_type: "move_party", direction: "east" });
    expect(at()).toBe("3,1");
    expect((await flags())["nave.seen"]).toBe(true);
    expect(view.journal.map((j) => j.text)).toContain("Cold water closes over your boots.");
    expect(ui.saw(/Speak the word/)).toBe(true);
    expect(ui.pages.find((pg) => /pale light/.test(pg.text))?.pic).toEqual({ svg: "monk" });

    // The sealed door: a wrong word does nothing; the rumour's word opens it.
    await send({ command_type: "move_party", direction: "east" });
    await send({ command_type: "move_party", direction: "east" });
    expect(at()).toBe("5,1");
    ui.answer = "bell";
    await rt.runAction("sealed-door");
    expect(ui.saw(/Nothing happens/)).toBe(true);
    ui.answer = "Marrow";
    await rt.runAction("sealed-door");
    expect((await flags())["door.open"]).toBe(true);
    expect(rt.actions().map((a) => a.id)).toEqual([]);
    await send({ command_type: "move_party", direction: "east" });
    expect(at()).toBe("6,1");

    // The crypt: the custom guardian, then the carvings, then the relic from osrlib's trigger.
    await send({ command_type: "use_stairs" });
    expect(view.location).toMatchObject({ level_number: 2, position: [1, 1] });
    expect(["encounter", "tactical"]).toContain(view.mode);
    expect(JSON.stringify(view.encounter)).toMatch(/Shrine Guardian|shrine guardian/i);
    await fight();
    expect(view.mode).toBe("exploring");
    expect(ui.saw(/Carvings cover the walls/)).toBe(true);
    const carries = () => view.party.some((m) => JSON.stringify(m.inventory).includes('"silver-reliquary"'));
    expect(carries()).toBe(true);
    expect(view.quests[0]!.objectives.find((o) => o.id === "guardian")?.state).toBe("complete");

    // Home: back up the stairs, out through the nave, and to town. The quest ends the adventure.
    await send({ command_type: "use_stairs" });
    expect(at()).toBe("6,1");
    // Doors swing shut behind the party: open each one met on the way back.
    for (let i = 0; i < 12 && at() !== "0,1"; i++) {
      const o = await api.call("send_command", { path, body: { command_type: "move_party", direction: "west" } as AnyCommand, query: { include: "view" } });
      if (o.accepted) {
        view = o.view!;
        await rt.afterChange();
      } else {
        expect(o.rejections[0]?.code).toBe("exploration.move.blocked");
        await send({ command_type: "open_door", direction: "west" });
      }
    }
    expect(at()).toBe("0,1");
    await send({ command_type: "travel_to_town" });
    expect(view.mode).toBe("victory");
    expect(view.journal.map((j) => j.text).join("\n")).toMatch(/The abbess weeps over the reliquary/);
  }, 180000);
});
