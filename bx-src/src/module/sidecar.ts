// The `bx.json` presentation sidecar (PLAN §2.2): everything BX adds to an osrlib adventure
// document without touching it. Keyed by the document's ids: wallsets per level, NPCs with
// portraits, title and start text, and BX events (§2.3), scripted sequences that present text and
// choices and act through referee commands and flags, so the rules engine still decides every
// outcome and the session's save keeps every result.
import { ADVENTURE_ICON_IDS } from "../art/adventure-icons";
import type { AdventureDocument } from "../engine/api";
import type { RulesetInput } from "../engine/bxapi";
import { NPC_PRESETS } from "../art/npcs";
import { SCENES, SCENE_IDS } from "../art/scenes";
import { type SetPiece, setPieceProblems } from "./setpiece";
import { DOOR_LOOK_IDS, FIXTURE_IDS, WALL_LOOK_IDS, parseSide } from "../view3d/wall-looks";

export const SIDECAR_KIND = "bx-sidecar";
export const SIDECAR_VERSION = 1;

export type FlagValue = string | number | boolean;
export type Ability = "str" | "int" | "wis" | "dex" | "con" | "cha";
export const ABILITIES: Ability[] = ["str", "int", "wis", "dex", "con", "cha"];
export const WALLSET_IDS = ["grey-stone", "red-dungeon", "wood", "cave", "forest", "town", "temple", "sewer", "castle", "crypt", "ice", "lava"] as const;
export type WallsetId = (typeof WALLSET_IDS)[number];

export interface Sidecar {
  kind: typeof SIDECAR_KIND;
  schema_version: number;
  /** The adventure this sidecar dresses: its `payload.name`. */
  adventure: string;
  /** `icon` names the adventure's picture on the title screen, from art/adventure-icons. */
  title?: { subtitle?: string; credits?: string; icon?: string };
  /** Shown when a new game starts, before anything else. */
  start_text?: string;
  /** Per level, keyed "dungeon_id:level_number". */
  levels?: Record<string, LevelDressing>;
  /** People events can show and quote, by id. */
  npcs?: Record<string, Npc>;
  events?: BxEvent[];
  /** osrlib's optional rules for games of this module, sent when a session starts. */
  ruleset?: RulesetInput;
  /** What the tavern's tables talk about. A rumour may set a flag when the party hears it. */
  rumours?: Rumour[];
  /** Who looks for work in the town's Hiring Hall. Left out: three hirelings at most, of every trade, at the characters' level. */
  hirelings?: HiringRules;
  /**
   * The module's art choices. Monsters by family, items by id: a BX drawing id or "svg:<id>".
   * Areas, keyed "dungeon_id:level_number:area_id": "monster:<family>", "item:<id>" or "svg:<id>".
   */
  art?: { monsters?: Record<string, string>; items?: Record<string, string>; areas?: Record<string, string> };
  /** SVGs the author imported, sanitized, by id. */
  svgs?: Record<string, string>;
  /**
   * Hand-made battlefields for keyed encounters, keyed "dungeon_id:level_number:area_id" (see
   * module/setpiece.ts). Used when battles are on the grid; otherwise the field comes from the map.
   */
  set_pieces?: Record<string, SetPiece>;
  /**
   * How the town lists the adventure's dungeons, by dungeon id: a quest of several dungeons in turn.
   * A dungeon whose `opens_when` doesn't hold is shown sealed, with the `sealed` text; one whose
   * `done_when` holds is shown done. Dungeons not listed are always open.
   */
  dungeons?: Record<string, DungeonGate>;
}

/** One dungeon's place in a quest of several: when it opens, and when it's done. */
export interface DungeonGate {
  /** A short label before its name on the town screen, like "Chapter 1". */
  label?: string;
  opens_when?: Condition[];
  done_when?: Condition[];
  /** What the town screen says about it while it's sealed. */
  sealed?: string;
}

/** How a level is drawn: its wallset, and looks and fixtures chosen by hand. */
export interface LevelDressing {
  wallset?: WallsetId;
  /** Wall looks by edge key ("x,y:north" or "x,y:west"). Walls not listed get one at random. */
  walls?: Record<string, string>;
  /** Door looks by edge key. Doors not listed get one at random. */
  doors?: Record<string, string>;
  /** Fixtures by wall side, "x,y:dir": the wall on that side of the cell, seen from the cell. */
  fixtures?: Record<string, string>;
}

export const TRADE_IDS = ["fighter", "cleric", "thief", "porter"] as const;
export type TradeId = (typeof TRADE_IDS)[number];
/** The most hirelings a party may have, in any module. */
export const MAX_HIRELINGS = 3;
export interface HiringRules {
  /** The most the party may hire, 0 to 3. With 0 the town has no Hiring Hall. */
  most?: number;
  /** The trades on the notice board. Left out: all of them. */
  trades?: TradeId[];
  /** How many levels below the characters' average the skilled ones are, 0 to 5. */
  levels_below?: number;
}

export interface Rumour {
  text: string;
  flag?: { key: string; value: FlagValue };
}

export interface Npc {
  name: string;
  /** Portrait: a class picture with these looks, or a monster family's picture. */
  portrait?: { class_id?: string; female?: boolean; skin?: string; hair?: string; garb?: string; style?: string } | { monster: string } | { svg: string } | { preset: string; skin?: string; hair?: string; garb?: string };
}

/** What starts an event. */
export type Trigger =
  /** A new game, once, before the party does anything. */
  | { on: "start" }
  /** The party arrives in town. */
  | { on: "town" }
  /** The party walks into an area of the adventure. */
  | { on: "area"; dungeon: string; level: number; area: string }
  /** The party steps onto a cell. */
  | { on: "cell"; dungeon: string; level: number; x: number; y: number }
  /** A flag takes a value (any value when `value` is left out). */
  | { on: "flag"; key: string; value?: FlagValue }
  /**
   * A button the player presses: in town, in an area, or facing one side of a wall ("x,y:dir"):
   * a lever, a push stone, something hidden in an alcove. Talking to people works this way too.
   */
  | { on: "action"; label: string; where: "town" | { dungeon: string; level: number; area: string } | { dungeon: string; level: number; wall: string } };

export type Condition =
  | { flag: string; equals: FlagValue; not?: boolean }
  | { flag: string; at_least: number; not?: boolean }
  /** True when the flag has any value; with `not`, when it has none. */
  | { flag: string; set: true; not?: boolean };

/** A picture beside an event's text. */
export type Pic = { npc: string } | { monster: string } | { item: string } | { svg: string } | { scene: string };

/**
 * Who a referee command acts on: a member id, or the event's chosen, first or every living member,
 * "@class:elf" for each living elf (and likewise for other class ids),
 * or "@holder": the first living member carrying the command's `item_id` (to take a quest item back).
 */
export type Who = "@chosen" | "@first" | "@party" | "@holder" | string;

/** Referee commands an event can send. `character_id` takes a Who. */
export type RefereeCommand = Record<string, unknown> & { command_type: string };

/** Commands events may use: those with rules that hold up outside the engine's own triggers. */
export const EVENT_COMMANDS = new Set([
  "set_flag",
  "increment_flag",
  "grant_item",
  "remove_item",
  "grant_coins",
  "remove_coins",
  "grant_valuable",
  "award_xp",
  "heal_member",
  "damage_member",
  "spawn_monsters",
  "spawn_npc_party",
  "set_door_state",
  "set_hidden_state",
  "set_trap_state",
  "place_party",
  "advance_time",
  "activate_quest",
  "reveal_objective",
  "complete_objective",
  "complete_quest",
  "add_journal_entry",
  "add_member",
  "remove_member",
  "resolve_area",
]);

export type Step =
  /** Text, with an optional title and picture (UA's Text Statement). */
  | { do: "text"; text: string; title?: string; pic?: Pic }
  /** An NPC speaks, with their portrait (UA's NPC Says). */
  | { do: "say"; npc: string; text: string }
  /** A question with buttons (UA's Question List and Button). Choices with conditions show only when they hold. */
  | { do: "ask"; text: string; npc?: string; pic?: Pic; choices: Choice[] }
  /** A typed answer, matched case-insensitively (UA's Enter Password). */
  | { do: "input"; text: string; npc?: string; answers: { match: string[]; steps: Step[] }[]; otherwise: Step[] }
  /** The player picks a member, who rolls a d20 under an ability score (UA's Who Tries). */
  | { do: "who_tries"; text: string; ability: Ability; modifier?: number; success: Step[]; failure: Step[] }
  /** A chance in six, rolled by the referee (UA's Random Event). */
  | { do: "random"; chance_in_six: number; success: Step[]; failure?: Step[] }
  /** Branch on flags (UA's Logic Block). */
  | { do: "if"; when: Condition[]; then: Step[]; else?: Step[] }
  /** Run another event's steps now (UA's Chain). */
  | { do: "chain"; event: string }
  /** Set or add to a flag. */
  | { do: "flag"; key: string; value: FlagValue }
  | { do: "add"; key: string; by: number }
  /** A line in the party's journal, with a speaker. */
  | { do: "journal"; text: string; npc?: string }
  /** Any of EVENT_COMMANDS, sent as the referee. */
  | { do: "referee"; command: RefereeCommand }
  /** Stop the event here. */
  | { do: "end" };

export interface Choice {
  label: string;
  if?: Condition[];
  steps: Step[];
}

export interface BxEvent {
  id: string;
  /** For the editor and the validator's messages. */
  name?: string;
  trigger: Trigger;
  conditions?: Condition[];
  /** Fire again each time the trigger matches. Events fire once by default. */
  repeatable?: boolean;
  /** Only fire this many chances in six, rolled by the referee. */
  chance_in_six?: number;
  steps: Step[];
}

/** The flag an event sets when it fires, so a once-only event stays fired in saves. */
export const firedFlag = (eventId: string) => `bx.fired.${eventId}`;

// Validation ---------------------------------------------------------------------------------------

export interface Issue {
  level: "error" | "warning";
  /** Where: a JSON-path-like location in the sidecar. */
  path: string;
  message: string;
}

/** Ids the validator checks against, beyond the adventure document: the engine's built-in catalogs. */
export interface Catalogs {
  items?: Set<string>;
  monsters?: Set<string>;
}

/**
 * Check a sidecar on its own and against its adventure: its shape, and that every dungeon, level,
 * area, cell, item, monster, quest, NPC and event it names exists. Flags it reads that nothing
 * sets are warnings: the adventure's own triggers may set them.
 */
export function validateSidecar(raw: unknown, doc: AdventureDocument | null, catalogs: Catalogs = {}): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ level: "error", path, message });
  const warn = (path: string, message: string) => issues.push({ level: "warning", path, message });
  if (!raw || typeof raw !== "object") {
    err("", "The sidecar is not a JSON object.");
    return issues;
  }
  const s = raw as Partial<Sidecar>;
  if (s.kind !== SIDECAR_KIND) err("kind", `Must be "${SIDECAR_KIND}".`);
  if (s.schema_version !== SIDECAR_VERSION) err("schema_version", `BX reads version ${SIDECAR_VERSION}.`);
  if (typeof s.adventure !== "string" || !s.adventure) err("adventure", "Name the adventure this sidecar belongs to.");
  if (s.title?.icon !== undefined && !ADVENTURE_ICON_IDS.has(s.title.icon)) warn("title.icon", `No adventure icon "${s.title.icon}"; the title screen shows the dungeon door.`);
  const adv = doc?.payload;
  if (adv && s.adventure && s.adventure !== adv.name) err("adventure", `Names "${s.adventure}", but the adventure is "${adv.name}".`);

  // What the adventure has.
  const levels = new Map<string, { width: number; height: number; areas: Set<string>; keyed: Set<string>; surprisable: Set<string> }>();
  for (const d of adv?.dungeons ?? [])
    for (const l of d.levels)
      levels.set(`${d.id}:${l.number}`, { width: l.width, height: l.height, areas: new Set(l.areas.map((a) => a.id)), keyed: new Set(l.areas.filter((a) => a.encounter).map((a) => a.id)),
        surprisable: new Set(l.areas.filter((a) => a.encounter && !a.encounter.party_aware).map((a) => a.id)),
      });
  const items = new Set([...(adv?.items ?? []).map((i) => i.id), ...(catalogs.items ?? [])]);
  const monsters = new Set([...(adv?.monsters ?? []).map((m) => (m as { id: string }).id), ...(catalogs.monsters ?? [])]);
  const quests = new Map((adv?.quests ?? []).map((q) => [q.id, new Set(q.objectives.map((o) => o.id))]));
  const npcs = new Set(Object.keys(s.npcs ?? {}));
  const svgs = new Set(Object.keys(s.svgs ?? {}));
  const events = new Map<string, number>();
  for (const [i, e] of (s.events ?? []).entries()) {
    if (!e?.id) continue;
    if (events.has(e.id)) err(`events[${i}].id`, `"${e.id}" is used twice.`);
    events.set(e.id, i);
  }

  // Flags: what's set anywhere, and what's read.
  const setFlags = new Set<string>();
  const readFlags: [string, string][] = [];
  const collectAdventureFlags = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(collectAdventureFlags);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if ((o.command_type === "set_flag" || o.command_type === "increment_flag") && typeof o.key === "string") setFlags.add(o.key);
      Object.values(o).forEach(collectAdventureFlags);
    }
  };
  collectAdventureFlags(adv?.triggers);
  collectAdventureFlags(adv?.quests);

  const checkPlace = (path: string, dungeon: unknown, level: unknown, area?: unknown, cell?: [unknown, unknown]) => {
    if (!adv) return;
    const l = levels.get(`${dungeon}:${level}`);
    if (!l) return err(path, `No level ${String(level)} in dungeon "${String(dungeon)}".`);
    if (area !== undefined && !l.areas.has(String(area))) err(path, `No area "${String(area)}" on ${String(dungeon)} level ${String(level)}.`);
    if (cell) {
      const [x, y] = cell;
      if (typeof x !== "number" || typeof y !== "number" || x < 0 || y < 0 || x >= l.width || y >= l.height) err(path, `Cell ${String(x)},${String(y)} is off the ${l.width}×${l.height} level.`);
    }
  };
  const checkConds = (path: string, conds: unknown) => {
    if (conds === undefined) return;
    if (!Array.isArray(conds)) return err(path, "Conditions must be a list.");
    conds.forEach((c: Partial<Condition> & Record<string, unknown>, i) => {
      if (!c || typeof c.flag !== "string") return err(`${path}[${i}]`, "A condition names a flag.");
      if (!("equals" in c) && !("at_least" in c) && !("set" in c)) err(`${path}[${i}]`, "A condition needs equals, at_least or set.");
      if ("at_least" in c && typeof c.at_least !== "number") err(`${path}[${i}].at_least`, "Must be a number.");
      readFlags.push([`${path}[${i}]`, c.flag]);
    });
  };
  const checkPic = (path: string, pic: unknown) => {
    if (pic === undefined) return;
    const p = pic as Record<string, unknown>;
    if (typeof p.npc === "string") {
      if (!npcs.has(p.npc)) err(path, `No NPC "${p.npc}".`);
    } else if (typeof p.item === "string") {
      if (catalogs.items && !items.has(p.item)) warn(path, `Item "${p.item}" isn't in the adventure or the catalog.`);
    } else if (typeof p.svg === "string") {
      if (!svgs.has(p.svg)) err(path, `No imported picture "${p.svg}".`);
    } else if (typeof p.scene === "string") {
      if (!SCENES[p.scene]) err(path, `No scene "${p.scene}": the scenes are ${SCENE_IDS.join(", ")}.`);
    } else if (typeof p.monster !== "string") err(path, "A picture is an npc, a monster, an item, a scene or an imported picture.");
  };
  const checkCommand = (path: string, cmd: unknown) => {
    const c = cmd as Record<string, unknown> | null;
    if (!c || typeof c.command_type !== "string") return err(path, "A referee step needs a command with a command_type.");
    if (!EVENT_COMMANDS.has(c.command_type)) return err(path, `Events can't send "${c.command_type}".`);
    if ((c.command_type === "set_flag" || c.command_type === "increment_flag") && typeof c.key === "string") setFlags.add(c.key);
    if ((c.command_type === "grant_item" || c.command_type === "remove_item") && typeof c.item_id === "string" && (adv || catalogs.items) && !items.has(c.item_id))
      err(path, `No item "${c.item_id}" in the adventure or the catalog.`);
    if (c.command_type === "spawn_monsters" && typeof c.template_id === "string" && (adv?.monsters?.length || catalogs.monsters) && !monsters.has(c.template_id))
      err(path, `No monster "${c.template_id}" in the adventure or the catalog.`);
    if (["activate_quest", "complete_quest", "reveal_objective", "complete_objective"].includes(c.command_type) && adv) {
      const q = quests.get(String(c.quest_id));
      if (!q) err(path, `No quest "${String(c.quest_id)}".`);
      else if ("objective_id" in c && !q.has(String(c.objective_id))) err(path, `Quest "${String(c.quest_id)}" has no objective "${String(c.objective_id)}".`);
    }
    if (c.command_type === "place_party" && typeof c.dungeon_id === "string") checkPlace(path, c.dungeon_id, c.level_number);
  };
  const checkSteps = (path: string, steps: unknown, depth = 0) => {
    if (!Array.isArray(steps)) return err(path, "Steps must be a list.");
    if (depth > 30) return err(path, "Steps are nested too deeply.");
    steps.forEach((raw: Record<string, unknown>, i) => {
      const p = `${path}[${i}]`;
      const st = raw as Step & Record<string, unknown>;
      switch (st?.do) {
        case "text":
          if (typeof st.text !== "string") err(p, "Text needs text.");
          checkPic(`${p}.pic`, st.pic);
          break;
        case "say":
          if (typeof st.text !== "string") err(p, "Say needs text.");
          if (!npcs.has(st.npc)) err(`${p}.npc`, `No NPC "${String(st.npc)}".`);
          break;
        case "ask":
          if (!Array.isArray(st.choices) || !st.choices.length) err(`${p}.choices`, "A question needs choices.");
          else
            st.choices.forEach((c, j) => {
              if (typeof c.label !== "string" || !c.label) err(`${p}.choices[${j}].label`, "A choice needs a label.");
              checkConds(`${p}.choices[${j}].if`, c.if);
              checkSteps(`${p}.choices[${j}].steps`, c.steps, depth + 1);
            });
          if (st.npc !== undefined && !npcs.has(st.npc)) err(`${p}.npc`, `No NPC "${st.npc}".`);
          checkPic(`${p}.pic`, st.pic);
          break;
        case "input":
          if (!Array.isArray(st.answers)) err(`${p}.answers`, "Input needs answers.");
          else st.answers.forEach((a, j) => checkSteps(`${p}.answers[${j}].steps`, a.steps, depth + 1));
          checkSteps(`${p}.otherwise`, st.otherwise ?? [], depth + 1);
          if (st.npc !== undefined && !npcs.has(st.npc)) err(`${p}.npc`, `No NPC "${st.npc}".`);
          break;
        case "who_tries":
          if (!ABILITIES.includes(st.ability)) err(`${p}.ability`, `Must be one of ${ABILITIES.join(", ")}.`);
          checkSteps(`${p}.success`, st.success, depth + 1);
          checkSteps(`${p}.failure`, st.failure, depth + 1);
          break;
        case "random":
          if (typeof st.chance_in_six !== "number" || st.chance_in_six < 0 || st.chance_in_six > 6) err(`${p}.chance_in_six`, "Must be 0 to 6.");
          checkSteps(`${p}.success`, st.success, depth + 1);
          if (st.failure) checkSteps(`${p}.failure`, st.failure, depth + 1);
          break;
        case "if":
          checkConds(`${p}.when`, st.when);
          checkSteps(`${p}.then`, st.then, depth + 1);
          if (st.else) checkSteps(`${p}.else`, st.else, depth + 1);
          break;
        case "chain":
          if (!events.has(st.event)) err(`${p}.event`, `No event "${String(st.event)}".`);
          break;
        case "flag":
          if (typeof st.key !== "string") err(p, "A flag step names a key.");
          else setFlags.add(st.key);
          break;
        case "add":
          if (typeof st.key !== "string" || typeof st.by !== "number") err(p, "An add step needs a key and a number.");
          else setFlags.add(st.key);
          break;
        case "journal":
          if (typeof st.text !== "string") err(p, "A journal step needs text.");
          if (st.npc !== undefined && !npcs.has(st.npc)) err(`${p}.npc`, `No NPC "${st.npc}".`);
          break;
        case "referee":
          checkCommand(`${p}.command`, st.command);
          break;
        case "end":
          break;
        default:
          err(p, `Unknown step "${String((raw as { do?: unknown })?.do)}".`);
      }
    });
  };

  if (s.ruleset !== undefined && (typeof s.ruleset !== "object" || s.ruleset === null || Array.isArray(s.ruleset))) err("ruleset", "Must be an object of osrlib ruleset options.");
  for (const [key, l] of Object.entries(s.levels ?? {})) {
    const [d, n] = key.split(":");
    checkPlace(`levels.${key}`, d, Number(n));
    if (l?.wallset && !WALLSET_IDS.includes(l.wallset)) err(`levels.${key}.wallset`, `Must be one of ${WALLSET_IDS.join(", ")}.`);
    const size = levels.get(key);
    const edgeOk = (edge: string) => {
      const m = /^(\d+),(\d+):(north|west)$/.exec(edge);
      return !!m && (!size || (Number(m[1]) <= size.width && Number(m[2]) <= size.height));
    };
    for (const [what, looks, ids] of [
      ["walls", l?.walls, WALL_LOOK_IDS],
      ["doors", l?.doors, DOOR_LOOK_IDS],
    ] as const) {
      for (const [edge, look] of Object.entries(looks ?? {})) {
        const path = `levels.${key}.${what}.${edge}`;
        if (!edgeOk(edge)) err(path, 'An edge is "x,y:north" or "x,y:west", on the level.');
        if (!ids.has(look)) err(path, `No ${what === "walls" ? "wall" : "door"} look "${look}". Known: ${[...ids].join(", ")}.`);
      }
    }
    for (const [at, id] of Object.entries(l?.fixtures ?? {})) {
      const path = `levels.${key}.fixtures.${at}`;
      const side = parseSide(at);
      if (!side) err(path, 'A wall side is "x,y:north", "x,y:east", "x,y:south" or "x,y:west".');
      else if (size && (side.x >= size.width || side.y >= size.height)) err(path, `Cell ${side.x},${side.y} is off the ${size.width}×${size.height} level.`);
      if (!FIXTURE_IDS.has(id)) err(path, `No fixture "${id}". Known: ${[...FIXTURE_IDS].join(", ")}.`);
    }
  }
  for (const [id, npc] of Object.entries(s.npcs ?? {})) {
    if (!npc?.name) err(`npcs.${id}.name`, "An NPC needs a name.");
    const portrait = npc?.portrait as Record<string, unknown> | undefined;
    if (portrait && typeof portrait.svg === "string" && !svgs.has(portrait.svg)) err(`npcs.${id}.portrait`, `No imported picture "${portrait.svg}".`);
    if (portrait && typeof portrait.preset === "string" && !(portrait.preset in NPC_PRESETS)) err(`npcs.${id}.portrait`, `No NPC portrait "${portrait.preset}".`);
  }
  for (const [id, markup] of Object.entries(s.svgs ?? {})) if (typeof markup !== "string" || !/^<svg[\s>]/.test(markup)) err(`svgs.${id}`, "Must be an SVG picture.");
  const checkRef = (path: string, ref: unknown, kinds: string[]) => {
    if (typeof ref !== "string" || !ref) return err(path, "Must name a picture.");
    const [kind, ...rest] = ref.includes(":") ? ref.split(":") : ["", ref];
    const id = rest.join(":");
    if (kind === "svg") {
      if (!svgs.has(id)) err(path, `No imported picture "${id}".`);
    } else if (kind === "scene" && kinds.includes("scene")) {
      if (!SCENES[id]) err(path, `No scene "${id}".`);
    } else if (kind && !kinds.includes(kind)) err(path, `A picture here is ${kinds.map((k) => `"${k}:…"`).join(", ")} or "svg:…".`);
  };
  for (const [fam, ref] of Object.entries(s.art?.monsters ?? {})) checkRef(`art.monsters.${fam}`, ref, []);
  for (const [item, ref] of Object.entries(s.art?.items ?? {})) {
    checkRef(`art.items.${item}`, ref, []);
    if ((adv || catalogs.items) && !items.has(item)) warn(`art.items.${item}`, `No item "${item}" in the adventure or the catalog.`);
  }
  for (const [key, ref] of Object.entries(s.art?.areas ?? {})) {
    const [d, n, a] = key.split(":");
    checkPlace(`art.areas.${key}`, d, Number(n), a);
    checkRef(`art.areas.${key}`, ref, ["monster", "item", "scene"]);
    if (!String(ref).includes(":")) err(`art.areas.${key}`, 'Use "monster:…", "item:…", "scene:…" or "svg:…".');
  }
  for (const [key, sp] of Object.entries(s.set_pieces ?? {})) {
    const [d, n, a] = key.split(":");
    checkPlace(`set_pieces.${key}`, d, Number(n), a);
    // A room with no keyed encounter can still have one: its things stand in the 3D view.
    // A surprised party loses its first round inside the move that opens the encounter, before BX can
    // lay out the set piece, and osrlib takes a battlefield only before the first round.
    if (adv && levels.get(`${d}:${n}`)?.surprisable.has(String(a)))
      warn(`set_pieces.${key}`, "The party can be surprised here, and then the first round is fought before the set piece is laid out. Tick the encounter's \"Party aware of them\" so it's always used.");
    for (const p of setPieceProblems(sp)) err(`set_pieces.${key}`, p);
  }
  for (const [id, g] of Object.entries(s.dungeons ?? {})) {
    if (adv && !adv.dungeons.some((d) => d.id === id)) err(`dungeons.${id}`, `No dungeon "${id}".`);
    checkConds(`dungeons.${id}.opens_when`, g?.opens_when);
    checkConds(`dungeons.${id}.done_when`, g?.done_when);
  }
  const hr = s.hirelings as unknown;
  if (hr !== undefined) {
    if (typeof hr !== "object" || hr === null || Array.isArray(hr)) err("hirelings", "Must be an object of hiring settings.");
    else {
      const { most, trades, levels_below } = hr as Record<string, unknown>;
      const whole = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
      if (most !== undefined && !whole(most, MAX_HIRELINGS)) err("hirelings.most", `Must be a whole number from 0 to ${MAX_HIRELINGS}.`);
      if (levels_below !== undefined && !whole(levels_below, 5)) err("hirelings.levels_below", "Must be a whole number from 0 to 5.");
      if (trades !== undefined && !(Array.isArray(trades) && trades.every((t) => (TRADE_IDS as readonly unknown[]).includes(t)))) err("hirelings.trades", `Must be a list of ${TRADE_IDS.join(", ")}.`);
    }
  }
  if (s.rumours !== undefined && !Array.isArray(s.rumours)) err("rumours", "Rumours must be a list.");
  for (const [i, r] of (Array.isArray(s.rumours) ? s.rumours : []).entries()) {
    if (!r || typeof r.text !== "string" || !r.text.trim()) err(`rumours[${i}].text`, "A rumour needs text.");
    if (r?.flag) {
      if (typeof r.flag.key !== "string" || !r.flag.key) err(`rumours[${i}].flag`, "A rumour's flag needs a key.");
      else setFlags.add(r.flag.key);
    }
  }
  if (!Array.isArray(s.events ?? [])) err("events", "Events must be a list.");
  for (const [i, e] of (s.events ?? []).entries()) {
    const p = `events[${i}]`;
    if (!e || typeof e.id !== "string" || !e.id) {
      err(`${p}.id`, "An event needs an id.");
      continue;
    }
    const t = e.trigger as Trigger & Record<string, unknown>;
    switch (t?.on) {
      case "start":
      case "town":
        break;
      case "area":
        checkPlace(`${p}.trigger`, t.dungeon, t.level, t.area);
        break;
      case "cell":
        checkPlace(`${p}.trigger`, t.dungeon, t.level, undefined, [t.x, t.y]);
        break;
      case "flag":
        if (typeof t.key !== "string") err(`${p}.trigger.key`, "A flag trigger names a key.");
        else readFlags.push([`${p}.trigger`, t.key]);
        break;
      case "action":
        if (typeof t.label !== "string" || !t.label) err(`${p}.trigger.label`, "An action needs a label.");
        if (t.where !== "town") {
          const w = t.where as { dungeon?: string; level?: number; area?: string; wall?: string } | undefined;
          if (!w || typeof w !== "object") err(`${p}.trigger.where`, 'Must be "town", an area or a wall.');
          else if (w.wall !== undefined) {
            const side = parseSide(String(w.wall));
            if (!side) err(`${p}.trigger.where.wall`, 'A wall is "x,y:north", "x,y:east", "x,y:south" or "x,y:west".');
            else checkPlace(`${p}.trigger.where`, w.dungeon, w.level, undefined, [side.x, side.y]);
          } else checkPlace(`${p}.trigger.where`, w.dungeon, w.level, w.area);
        }
        break;
      default:
        err(`${p}.trigger`, "Unknown trigger.");
    }
    checkConds(`${p}.conditions`, e.conditions);
    if (e.chance_in_six !== undefined && (e.chance_in_six < 0 || e.chance_in_six > 6)) err(`${p}.chance_in_six`, "Must be 0 to 6.");
    checkSteps(`${p}.steps`, e.steps);
  }
  for (const [path, key] of readFlags) if (!setFlags.has(key) && !key.startsWith("bx.fired.")) warn(path, `Nothing in the module sets flag "${key}".`);
  return issues;
}
