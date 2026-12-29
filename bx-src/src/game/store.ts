import { preference } from "./preferences";
// The game's state: the open session, its player view and legal commands, the text log, and the
// door lore. The screen sends every command through `send`, and redraws when told to.
import {
  type AnyCommand,
  ApiError,
  type BxApi,
  type CommandOutcome,
  type PlayerView,
  type SessionInfo,
} from "../engine/api";
import { sendAsReferee } from "../module/runtime";
import { type Here, type LoreBook, currentLevel, here, learnDoors } from "./map";
import { condense, named, namesOf, reason, worthSaying } from "./words";

export type LineKind = "msg" | "bad" | "info" | "title";
export interface Line {
  text: string;
  kind: LineKind;
}

export interface Change {
  /** Where the party stood before the command, to animate from. */
  before: Here | null;
  cmd: AnyCommand | null;
  outcome: CommandOutcome | null;
  /** The view before the command, to play a battle round back from. */
  viewBefore?: PlayerView | null;
  /** Names from before and after: monsters a battle's end took out of the view keep theirs. */
  names?: Map<string, string>;
  /** Repeat inventory results over the view when a sheet covers the log. */
  notice?: string[];
}

const LORE_KEY = (id: string) => `bx.lore.${id}`;

const STANCE_NOW: Record<string, string> = {
  attacks: "They attack!",
  hostile: "They are hostile.",
  uncertain: "They watch, uncertain.",
  indifferent: "They don't seem to care.",
  friendly: "They seem friendly.",
};

/** What to tell the players when a command succeeds without a message of its own. */
const QUIET: Record<string, (cmd: AnyCommand, view: PlayerView | null, names: Map<string, string>) => string> = {
  parley: (cmd, view, names) => {
    const who = (cmd.command_type === "parley" ? names.get(cmd.character_id) : undefined) ?? "The party";
    const stance = view?.encounter?.stance;
    return `${who} calls out to them. ${stance ? (STANCE_NOW[stance] ?? "") : "No answer."}`.trim();
  },
  wait: () => "The party waits.",
};
const MAX_LINES = 400;

function inventoryAction(cmd: AnyCommand) {
  return cmd.command_type === "use_item" || cmd.command_type === "take_treasure" ||
    cmd.command_type === "give_items" || (cmd.command_type === "take_tactical_action" && cmd.action.action === "give_item");
}

/** Some potions attach a silent effect. Describe only changes in the player view, keeping durations secret. */
function describePotion(told: string[], outcome: CommandOutcome, viewBefore: PlayerView | null, view: PlayerView) {
  for (const e of outcome.events) {
    if (e.event_type !== "item_used" || !e.code.startsWith("items.potion.")) continue;
    const id = e.target_id ?? e.character_id;
    const drinker = view.party.find(m => m.id === id);
    if (!drinker) continue;
    // The drink message already names the newly identified potion. Hide its instance id.
    const identified = told.findIndex(m => m.startsWith(e.instance_id + " is identified"));
    if (identified >= 0) told.splice(identified, 1);
    const potion = e.item_names[e.instance_id] ?? "potion";
    if (e.code === "items.potion.mixed") told.unshift(`${drinker.name} drinks the ${potion}.`);
    const previous = viewBefore?.party.find(m => m.id === id);
    if (previous && (previous.current_hp !== drinker.current_hp || potion === "potion of healing")) {
      told.push(`${drinker.name} has ${drinker.current_hp}/${drinker.max_hp} HP${previous.current_hp === drinker.current_hp ? " (unchanged)" : ""}.`);
    }
    for (const effect of view.effects) {
      if (effect.character_id !== id || effect.kind.endsWith("_cooldown")) continue;
      if (viewBefore?.effects.some(old => old.character_id === id && old.kind === effect.kind)) continue;
      const label = effect.kind === "potion_sickness" ? "potion sickness" : effect.kind.replace(/^potion_(of_)?/, "").replaceAll("_", " ");
      told.push(`${drinker.name} ${effect.kind === "potion_sickness" ? "suffers from" : "gains"} ${label}.`);
    }
    for (const note of e.manual) if (!told.some(m => m.includes(note))) told.push(note);
  }
}

export class Game {
  session: SessionInfo | null = null;
  view: PlayerView | null = null;
  /** The command types legal in the current mode. */
  legal = new Set<string>();
  lore: LoreBook = {};
  lines: Line[] = [];
  /** The last encounter's start, for the encounter screen: who was surprised. */
  surprise: { party: boolean; monsters: boolean } | null = null;
  busy = false;
  private listeners = new Set<(c: Change) => void>();

  constructor(readonly api: BxApi) {}

  onChange(fn: (c: Change) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(c: Change) {
    for (const fn of this.listeners) fn(c);
  }

  say(text: string, kind: LineKind = "msg") {
    this.lines.push({ text, kind });
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
  }

  get names() {
    return namesOf(this.view);
  }

  async open(sessionId: string) {
    const sid = { session_id: sessionId };
    const [session, view, legal] = await Promise.all([
      this.api.call("get_session", { path: sid }),
      this.api.call("get_player_view", { path: sid }),
      this.api.call("list_session_commands", { path: sid }),
    ]);
    this.session = session;
    this.view = view;
    this.legal = new Set(legal.commands.map((c) => c.command_type));
    this.lore = preference(LORE_KEY(session.id), (v): v is LoreBook => !!v && typeof v === "object" && !Array.isArray(v), {});
    this.lines = [];
    this.surprise = null;
    this.say(view.adventure_name, "title");
    const lastJournal = view.journal.at(-1);
    if (lastJournal) this.say(named(String((lastJournal as { text?: string }).text ?? ""), this.names), "info");
    localStorage.setItem("bx.game.session", session.id);
    this.emit({ before: null, cmd: null, outcome: null });
  }

  close() {
    this.session = null;
    this.view = null;
    this.legal.clear();
    localStorage.removeItem("bx.game.session");
  }

  /**
   * Send a command and report what happened in the text window. Returns the outcome, or null when
   * bxapi refused the request outright (a malformed command).
   */
  async send(cmd: AnyCommand): Promise<CommandOutcome | null> {
    if (!this.session || this.busy) return null;
    this.busy = true;
    const before = this.view ? here(this.view) : null;
    const viewBefore = this.view;
    const areaBefore = this.areaHere();
    try {
      const outcome = await this.api.call("send_command", {
        path: { session_id: this.session.id },
        query: { include: "view" },
        body: cmd,
      });
      // Names come from both views: monsters that just appeared, and monsters the encounter's end
      // took out of the view.
      const oldNames = this.names;
      if (outcome.view) this.view = outcome.view;
      const names = new Map([...oldNames, ...this.names]);
      // Walking into a room reads its description, right after the line that says so.
      const area = this.areaHere();
      const newArea = area && area.id !== areaBefore?.id && area.description ? area : null;
      let described = false;
      const inventory = inventoryAction(cmd) ||
        (cmd.command_type === "use_feature" && outcome.events.some(e => e.event_type === "item_acquired"));
      const told = condense(outcome.messages.filter(worthSaying), (this.view?.party ?? []).filter((m) => m.current_hp > 0).map((m) => m.id));
      if (cmd.command_type === "use_item" && outcome.accepted && this.view) {
        describePotion(told, outcome, viewBefore, this.view);
      }
      for (const m of told) {
        this.say(named(m, names), "msg");
        if (newArea && !described && m.includes(`"${newArea.name}"`)) {
          this.say(newArea.description, "info");
          described = true;
        }
      }
      if (newArea && !described) this.say(newArea.description, "info");
      // Some commands succeed with nothing the players see (the dice behind them are the referee's).
      if (outcome.accepted && !told.length) {
        const quiet = QUIET[cmd.command_type]?.(cmd, this.view, names);
        if (quiet) this.say(quiet, "msg");
      }
      const refusals = outcome.rejections.map(r => reason(r, names));
      for (const refusal of refusals) this.say(refusal, "bad");
      const notice = inventory ? [...told.map(m => named(m, names)), ...refusals] : undefined;
      for (const e of outcome.events) {
        if (e.event_type === "encounter_started") this.surprise = { party: e.party_surprised, monsters: e.monsters_surprised };
      }
      // Arriving on a level reads its description; walking into a room reads the room's.
      const after = this.view ? here(this.view) : null;
      if (after && (after.dungeon !== before?.dungeon || after.level !== before?.level)) {
        const desc = this.view ? currentLevel(this.view)?.description : "";
        if (desc) this.say(desc, "info");
      }
      if (learnDoors(this.lore, before, cmd, outcome)) localStorage.setItem(LORE_KEY(this.session.id), JSON.stringify(this.lore));
      const [legal, session] = await Promise.all([
        this.api.call("list_session_commands", { path: { session_id: this.session.id } }),
        this.api.call("get_session", { path: { session_id: this.session.id } }),
      ]);
      this.legal = new Set(legal.commands.map((c) => c.command_type));
      this.session = session;
      this.emit({ before, cmd, outcome, viewBefore, names, notice });
      return outcome;
    } catch (e) {
      const text = e instanceof ApiError ? (e.problem.detail ?? e.problem.title ?? e.message) : String(e);
      this.say(text, "bad");
      this.emit({ before, cmd, outcome: null, notice: inventoryAction(cmd) ? [text] : undefined });
      return null;
    } finally {
      this.busy = false;
    }
  }

  /**
   * Send a command as the referee, for a module's events: say what the players would see (never
   * the referee's own notes), then refresh the view.
   */
  async referee(cmd: AnyCommand, opts: { quiet?: boolean } = {}): Promise<CommandOutcome | null> {
    if (!this.session) return null;
    const before = this.view ? here(this.view) : null;
    const viewBefore = this.view;
    const { outcome, messages } = await sendAsReferee(this.api, this.session.id, cmd);
    const oldNames = this.names;
    const sid = { session_id: this.session.id };
    const [view, legal, session] = await Promise.all([
      this.api.call("get_player_view", { path: sid }),
      this.api.call("list_session_commands", { path: sid }),
      this.api.call("get_session", { path: sid }),
    ]);
    this.view = view;
    this.legal = new Set(legal.commands.map((c) => c.command_type));
    this.session = session;
    const names = new Map([...oldNames, ...this.names]);
    if (!opts.quiet) for (const m of messages.filter(worthSaying)) this.say(named(m, names), "msg");
    for (const e of outcome.events) if (e.event_type === "encounter_started") this.surprise = { party: e.party_surprised, monsters: e.monsters_surprised };
    this.emit({ before, cmd, outcome: { ...outcome, view }, viewBefore, names });
    return outcome;
  }

  /** Read the view again, after changes made without `send` or `referee`. */
  async refresh() {
    if (!this.session) return;
    const before = this.view ? here(this.view) : null;
    const sid = { session_id: this.session.id };
    const [view, legal, session] = await Promise.all([
      this.api.call("get_player_view", { path: sid }),
      this.api.call("list_session_commands", { path: sid }),
      this.api.call("get_session", { path: sid }),
    ]);
    this.view = view;
    this.legal = new Set(legal.commands.map((c) => c.command_type));
    this.session = session;
    this.emit({ before, cmd: null, outcome: null });
  }

  /** The area the party stands in, if it has walked into one. */
  areaHere() {
    const v = this.view;
    if (!v) return null;
    const h = here(v);
    const level = currentLevel(v);
    if (!h || !level) return null;
    return level.areas.find((a) => a.cells.some(([x, y]) => x === h.x && y === h.y)) ?? null;
  }

  can(type: string) {
    return this.legal.has(type);
  }
}
