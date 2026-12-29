// The BX event runtime (PLAN §2.3): after every command, find the sidecar's events whose trigger
// matches (a new game, arriving in town, an area or cell, a flag), check their conditions, and play
// their steps: pages of text and choices through the UI, and referee commands and flags through
// bxapi. Every result lives in the session as flags (including which events have fired), so saves
// keep them and the rules engine's own triggers and quests react to them.
import type { AnyCommand, BxApi, CommandOutcome, MemberView, PlayerView } from "../engine/api";
import type { Ability, BxEvent, Condition, FlagValue, Pic, Sidecar, Step, Trigger } from "./sidecar";
import { characters, MAX_CHARACTERS } from "../game/company";
import { firedFlag } from "./sidecar";

/** One page an event shows: text, who says it, a picture, and the buttons under it. */
export interface Page {
  title?: string;
  text: string;
  /** The speaker's name, for NPC lines. */
  speaker?: string;
  pic?: Pic;
  buttons: string[];
}

/** What the runtime needs from the screen. Each call resolves when the player answers. */
export interface EventUI {
  /** Show a page; resolves with the index of the button pressed. */
  page(p: Page): Promise<number>;
  /** Ask for typed text. */
  input(p: Page): Promise<string>;
  /** Have the player pick one of these members; resolves with their id. */
  pickMember(p: Page, members: MemberView[]): Promise<string>;
}

/** What the runtime needs from the game. */
export interface EventHost {
  api: BxApi;
  sessionId(): string;
  view(): PlayerView;
  /** Send a referee command, tell the players what they'd see, and refresh the game's view. */
  referee(cmd: AnyCommand): Promise<CommandOutcome | null>;
  say(text: string, kind?: "msg" | "info" | "bad"): void;
  /** Fight the next meeting in the open on this field (`world.battlefields["event:<field>"]`). */
  battlefield?(field: string): void;
  /** The hex the party's ship is really on, while it's at sea. The engine has it in port. */
  seaHex?(): string | null;
}

type Flags = Record<string, FlagValue>;

const STARTED = "bx.started";
const RUN_MODES = new Set(["exploring", "town", "traveling"]);
/** Events already playing, and flag events, carry on after a quest ends the adventure: its last words still show. */
const PLAY_MODES = new Set(["exploring", "town", "traveling", "victory"]);
/** Chains and nested choices stop here: a module that loops can't hang the game. */
const MAX_STEPS = 500;

export function holds(conds: Condition[] | undefined, flags: Flags): boolean {
  for (const c of conds ?? []) {
    const v = flags[c.flag];
    let ok: boolean;
    if ("equals" in c) ok = v === c.equals || (v !== undefined && String(v) === String(c.equals));
    else if ("at_least" in c) ok = typeof v === "number" && v >= c.at_least;
    else ok = v !== undefined && v !== null;
    if (c.not ? ok : !ok) return false;
  }
  return true;
}

/** Where the party is, as the triggers see it. */
export interface Place {
  mode: string;
  town: boolean;
  /** Which of the map's towns, on a map. */
  townId?: string;
  dungeon?: string;
  level?: number;
  cell?: string;
  area?: string;
  /** The wall the party faces: "x,y:dir". */
  wall?: string;
}

export function placeOf(v: PlayerView): Place {
  const loc = v.location;
  if (loc.kind !== "dungeon" || !loc.position) return { mode: v.mode, town: v.mode === "town" || loc.kind === "town", townId: loc.town_id ?? undefined };
  const [x, y] = loc.position;
  const ex = v.explored.find((l) => l.dungeon_id === loc.dungeon_id && l.level_number === loc.level_number);
  const area = ex?.areas.find((a) => a.cells.some(([ax, ay]) => ax === x && ay === y));
  return { mode: v.mode, town: false, dungeon: loc.dungeon_id ?? undefined, level: loc.level_number ?? undefined, cell: `${x},${y}`, area: area?.id, wall: `${x},${y}:${loc.facing ?? "north"}` };
}

const placeKey = (p: Place) => (p.town ? `town:${p.townId ?? ""}` : p.mode === "traveling" ? "road" : `${p.dungeon}:${p.level}:${p.cell}`);

/** Send a referee command as the referee. Returns the outcome and the lines the players see. */
export async function sendAsReferee(api: BxApi, sessionId: string, cmd: AnyCommand): Promise<{ outcome: CommandOutcome; messages: string[] }> {
  const path = { session_id: sessionId };
  const before = await api.call("list_events", { path, query: { visibility: "player", limit: 1 } });
  const outcome = await api.call("send_command", { path, body: cmd, role: "referee" });
  const after = await api.call("list_events", { path, query: { visibility: "player", after: before.total, limit: 200 } });
  return { outcome, messages: after.messages };
}

/** The dice osrlib has. */
const DICE = [2, 3, 4, 6, 8, 10, 12, 20, 100];

/** Roll dice as the referee, on the record. A single die osrlib hasn't got, such as 1d15, is the next one up, rolled again when it's over. */
export async function rollDice(api: BxApi, sessionId: string, expression: string): Promise<number> {
  const odd = Number(/^1d(\d+)$/.exec(expression)?.[1] ?? 0);
  if (odd === 1) return 1;
  if (odd && !DICE.includes(odd)) {
    const die = DICE.find((n) => n > odd);
    if (!die) throw new Error(`There's no way to roll ${expression}.`);
    for (;;) {
      const n = await rollDice(api, sessionId, `1d${die}`);
      if (n <= odd) return n;
    }
  }
  const path = { session_id: sessionId };
  await api.call("send_command", { path, body: { command_type: "roll_dice", expression } as AnyCommand, role: "referee" });
  const page = await api.call("list_events", { path, query: { visibility: "referee", limit: 1 }, role: "referee" });
  const last = await api.call("list_events", { path, query: { visibility: "referee", after: Math.max(0, page.total - 1), limit: 1 }, role: "referee" });
  const e = last.events.at(-1) as { event_type?: string; total?: number } | undefined;
  if (e?.event_type !== "dice_rolled" || typeof e.total !== "number") throw new Error(`The referee's ${expression} roll went missing.`);
  return e.total;
}

export class EventRuntime {
  private flags: Flags = {};
  /** The hex the party is really on, from the referee's view: only for matching triggers, never to show. */
  private hex: string | undefined;
  private lastHex: string | undefined;
  private last: Place | null = null;
  private running = false;
  private steps = 0;
  /** Set when the module's events can't run, so the game says so once and carries on. */
  broken: string | null = null;

  constructor(
    private host: EventHost,
    readonly sidecar: Sidecar,
    private ui: EventUI,
  ) {}

  get busy() {
    return this.running;
  }

  private get events(): BxEvent[] {
    return this.sidecar.events ?? [];
  }

  /** A flag's value as last read or set, without asking the engine. */
  flag(key: string): FlagValue | undefined {
    return this.flags[key];
  }

  /** Read the session's flags. */
  async refreshFlags(): Promise<Flags> {
    const rv = await this.host.api.call("get_referee_view", { path: { session_id: this.host.sessionId() }, role: "referee" });
    this.flags = { ...(rv.flags as Flags) };
    this.hex = this.host.seaHex?.() ?? rv.journey?.at;
    return this.flags;
  }

  /**
   * A session opened: remember where the party stands (arriving there already happened), and
   * start a new game's events. `stood` is the party's place when the game began to open: a player quick
   * enough to have gone on by now has arrived somewhere, and that counts.
   */
  async opened(stood?: Place) {
    this.last = null;
    this.steps = 0;
    await this.refreshFlags();
    if (this.flags[STARTED] === undefined) {
      await this.guard(async () => {
        await this.setFlag(STARTED, true);
        if (this.sidecar.start_text) await this.ui.page({ title: this.host.view().adventure_name, text: this.sidecar.start_text, buttons: ["Begin"] });
        await this.fire((t) => t.on === "start");
      });
    }
    // A start event may have put the party where it is, which is no arrival.
    this.last = stood && !this.steps ? stood : placeOf(this.host.view());
    this.lastHex = this.hex;
    await this.afterChange();
  }

  /** After any command: fire the events its result triggers. */
  async afterChange() {
    if (this.running || !this.events.length) return;
    const v = this.host.view();
    const now = placeOf(v);
    // Triggers wait while an encounter or battle is on; they fire once the party is free again.
    if (!RUN_MODES.has(now.mode)) return;
    const prev = this.last;
    await this.guard(async () => {
      await this.refreshFlags();
      this.last = now;
      // Coming to a hex, not coming out onto it from its town or a dungeon.
      const arrived = now.mode === "traveling" && this.hex !== this.lastHex;
      this.lastHex = this.hex;
      const moved = !prev || placeKey(prev) !== placeKey(now);
      await this.fire((t) => {
        switch (t.on) {
          case "town":
            return now.town && (!prev || !prev.town || prev.townId !== now.townId) && (t.town === undefined || t.town === now.townId);
          case "hex":
            return arrived && !!this.hex && (typeof t.at === "string" ? t.at === this.hex : t.at.includes(this.hex));
          case "area":
            return moved && !!now.area && now.area !== prev?.area && t.dungeon === now.dungeon && t.level === now.level && t.area === now.area;
          case "cell":
            return moved && t.dungeon === now.dungeon && t.level === now.level && `${t.x},${t.y}` === now.cell;
          default:
            // Flag triggers fire as the run settles, below.
            return false;
        }
      });
    });
  }

  private flagChanged(key: string, value: FlagValue | undefined, before: Flags) {
    const now = this.flags[key];
    if (now === undefined || now === before[key]) return false;
    return value === undefined || String(now) === String(value);
  }

  /** Buttons for events the player can start here (talking to someone, using something). */
  actions(): { id: string; label: string }[] {
    const v = this.host.view();
    if (!RUN_MODES.has(v.mode) || this.running) return [];
    const p = placeOf(v);
    return this.events
      .filter((e) => {
        const t = e.trigger;
        if (t.on !== "action") return false;
        const w = t.where;
        const here = w === "town" ? p.town : "town" in w ? p.town && w.town === p.townId : "hex" in w ? v.mode === "traveling" && w.hex === this.hex : w.dungeon === p.dungeon && w.level === p.level && ("wall" in w ? w.wall === p.wall : w.area === p.area);
        return here && this.ready(e);
      })
      .map((e) => ({ id: e.id, label: (e.trigger as Extract<Trigger, { on: "action" }>).label }));
  }

  async runAction(id: string) {
    const e = this.events.find((x) => x.id === id);
    if (!e || this.running) return;
    await this.guard(async () => {
      await this.refreshFlags();
      if (this.ready(e)) await this.play(e);
    });
  }

  private ready(e: BxEvent) {
    return (e.repeatable || this.flags[firedFlag(e.id)] === undefined) && holds(e.conditions, this.flags);
  }

  private async guard(fn: () => Promise<void>) {
    this.running = true;
    this.steps = 0;
    // Flags as of the last check: whatever changed since (by a command, the engine's own triggers or
    // these steps) fires flag events, until nothing more changes.
    let base = { ...this.flags };
    try {
      await fn();
      for (let i = 0; i < 5; i++) {
        await this.refreshFlags();
        const before = base;
        const changed = Object.keys(this.flags).some((k) => String(this.flags[k]) !== String(before[k]));
        if (!changed) break;
        base = { ...this.flags };
        await this.fire((t) => t.on === "flag" && this.flagChanged(t.key, t.value, before));
      }
    } catch (e) {
      this.broken = e instanceof Error ? e.message : String(e);
      this.host.say(`The module's event stopped: ${this.broken}`, "bad");
    } finally {
      this.running = false;
    }
  }

  private async fire(match: (t: Trigger) => boolean) {
    for (const e of this.events) {
      if (!match(e.trigger) || !this.ready(e)) continue;
      if (!PLAY_MODES.has(this.host.view().mode)) return;
      if (e.chance_in_six !== undefined && (await this.roll("1d6")) > e.chance_in_six) continue;
      await this.play(e);
    }
  }

  private async play(e: BxEvent) {
    // Mark it fired first: a save made mid-event won't play it twice.
    if (!e.repeatable) await this.setFlag(firedFlag(e.id), true);
    await this.run(e.steps, { chosen: null });
  }

  /** Play steps in order. Returns false when a step ended the event. */
  private async run(steps: Step[], ctx: { chosen: string | null }): Promise<boolean> {
    for (const st of steps) {
      if (++this.steps > MAX_STEPS) throw new Error("the event ran too long (a chain that loops?)");
      // An encounter or battle the event started takes over; the rest of the event is dropped.
      if (!PLAY_MODES.has(this.host.view().mode)) return false;
      switch (st.do) {
        case "text":
          await this.ui.page({ title: st.title, text: st.text, pic: st.pic, buttons: ["Continue"] });
          break;
        case "say":
          await this.ui.page({ text: st.text, speaker: this.npcName(st.npc), pic: { npc: st.npc }, buttons: ["Continue"] });
          break;
        case "ask": {
          const open = st.choices.filter((c) => holds(c.if, this.flags));
          if (!open.length) break;
          const i = await this.ui.page({ text: st.text, speaker: st.npc ? this.npcName(st.npc) : undefined, pic: st.pic ?? (st.npc ? { npc: st.npc } : undefined), buttons: open.map((c) => c.label) });
          const choice = open[i] ?? open[0]!;
          if (!(await this.run(choice.steps, ctx))) return false;
          break;
        }
        case "input": {
          const said = (await this.ui.input({ text: st.text, speaker: st.npc ? this.npcName(st.npc) : undefined, pic: st.npc ? { npc: st.npc } : undefined, buttons: ["Say it"] })).trim().toLowerCase();
          const hit = st.answers.find((a) => a.match.some((m) => m.trim().toLowerCase() === said));
          if (!(await this.run(hit ? hit.steps : st.otherwise, ctx))) return false;
          break;
        }
        case "who_tries": {
          const living = this.host.view().party.filter((m) => m.current_hp > 0 && !m.conditions.some((c) => c === "dead" || c === "paralysed" || c === "asleep"));
          if (!living.length) break;
          const id = await this.ui.pickMember({ text: st.text, buttons: [] }, living);
          const m = living.find((x) => x.id === id) ?? living[0]!;
          ctx.chosen = m.id;
          const score = scoreOf(m, st.ability) + (st.modifier ?? 0);
          const roll = await this.roll("1d20");
          const ok = roll <= score;
          this.host.say(`${m.name} tries (${st.ability.toUpperCase()} ${score}): rolls ${roll}. ${ok ? "Success." : "Failure."}`, "info");
          if (!(await this.run(ok ? st.success : st.failure, ctx))) return false;
          break;
        }
        case "random": {
          const roll = await this.roll("1d6");
          const branch = roll <= st.chance_in_six ? st.success : (st.failure ?? []);
          if (!(await this.run(branch, ctx))) return false;
          break;
        }
        case "if":
          await this.refreshFlags();
          if (!(await this.run(holds(st.when, this.flags) ? st.then : (st.else ?? []), ctx))) return false;
          break;
        case "chain": {
          const next = this.events.find((x) => x.id === st.event);
          if (next) {
            if (!next.repeatable) await this.setFlag(firedFlag(next.id), true);
            if (!(await this.run(next.steps, ctx))) return false;
          }
          break;
        }
        case "flag":
          await this.setFlag(st.key, st.value);
          break;
        case "add":
          await this.referee({ command_type: "increment_flag", key: st.key, by: st.by });
          break;
        case "journal":
          await this.referee({ command_type: "add_journal_entry", text: st.text, speaker: st.npc ? this.npcName(st.npc) : null });
          break;
        case "referee":
          // The engine leaves room for hirelings, but a module's own people are characters: at most six.
          if (st.command.command_type === "add_member" && characters(this.host.view()).length >= MAX_CHARACTERS) throw new Error(`The party already has ${MAX_CHARACTERS} characters.`);
          await this.referee(st.command, ctx.chosen);
          break;
        case "battlefield":
          this.host.battlefield?.(st.field);
          break;
        case "end":
          return false;
      }
    }
    return true;
  }

  private npcName(id: string) {
    return this.sidecar.npcs?.[id]?.name ?? id;
  }

  private async setFlag(key: string, value: FlagValue) {
    await this.referee({ command_type: "set_flag", key, value });
  }

  private async roll(expr: string) {
    return rollDice(this.host.api, this.host.sessionId(), expr);
  }

  /** Send a referee command, with "@chosen", "@first" and "@party" turned into members. */
  private async referee(cmd: Record<string, unknown>, chosen: string | null = null) {
    const who = cmd.character_id;
    const living = this.host.view().party.filter((m) => m.current_hp > 0);
    let ids: (string | undefined)[] = [undefined];
    if (who === "@party") ids = living.map((m) => m.id);
    else if (typeof who === "string" && who.startsWith("@class:")) ids = living.filter((m) => m.class_id === who.slice(7)).map((m) => m.id);
    else if (who === "@first") ids = [living[0]?.id];
    else if (who === "@chosen") ids = [chosen ?? living[0]?.id];
    else if (who === "@holder") {
      const carries = (m: (typeof living)[number]) => ((m.inventory as { items?: { template?: { id?: string } }[] }).items ?? []).some((i) => i.template?.id === cmd.item_id);
      const holder = living.find(carries);
      // Nobody carries it (it was dropped, or sold): there's nothing to take.
      if (!holder) return;
      ids = [holder.id];
    }
    for (const id of ids) {
      const body = { source: null, ...cmd, ...(id ? { character_id: id } : {}) } as unknown as AnyCommand;
      const out = await this.host.referee(body);
      if (out && !out.accepted) {
        const why = out.rejections.map((r) => r.code).join("; ");
        throw new Error(`${cmd.command_type} was refused: ${why}`);
      }
      if (cmd.command_type === "set_flag") this.flags[String(cmd.key)] = cmd.value as FlagValue;
    }
  }
}

function scoreOf(m: MemberView, a: Ability): number {
  const s = m.scores as unknown as Record<string, number>;
  const long: Record<Ability, string> = { str: "strength", int: "intelligence", wis: "wisdom", dex: "dexterity", con: "constitution", cha: "charisma" };
  return s[a] ?? s[long[a]] ?? s[a.toUpperCase()] ?? 10;
}
