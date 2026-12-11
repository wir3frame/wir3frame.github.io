// The combat screen (PLAN §2.4). osrlib's battles are ranks and distances, not a tactical grid, so the
// board copies UA's look (a backdrop, icons and a bordered board) and takes its layout from the view:
// the party's ranks at the bottom, each monster group further up by its distance from the party line.
// Each member declares an action; every choice is checked with bxapi's round preview, whose candidate
// judgements mark which targets each action reaches. A resolved round plays back event by event.
import { spriteUse } from "../art/sprites";
import { battleBackdrop } from "../art/backdrops";
import { castFlare, fxFor, impact, projectile } from "../art/fx";
import type {
  AnyCommand,
  BattleCandidateInput,
  BattleDeclarationInput,
  BattleRoundPreview,
  CommandOutcome,
  EncounterGroupView,
  MemberView,
  PlayerView,
  Rejection,
} from "../engine/api";
import { act, h } from "./dom";
import { monsterIcon } from "../art/monsters";
import { iconSvg, lookFor } from "./looks";
import { currentLevel } from "./map";
import { carriedBy } from "./sheet";
import type { Change, Game } from "./store";
import { firstReason, named } from "./words";

type Decl = BattleDeclarationInput;
type GameEvent = CommandOutcome["events"][number] & Record<string, unknown>;

const W = 800;
const H = 480;
const SVG = "http://www.w3.org/2000/svg";

// What a member can fight with --------------------------------------------------------------------

interface Weapon {
  id: string;
  name: string;
  melee: boolean;
  missile: boolean;
  thrown?: boolean;
}

type RawItem = { instance_type?: string; instance_id?: string; template?: { id?: string; item_type?: string; qualities?: string[]; fired_by?: string[]; name?: string }; quantity?: number };

/** The weapons in hand, and flasks that can be thrown. */
export function weaponsOf(m: MemberView, v: PlayerView): Weapon[] {
  const inv = m.inventory as { wielded?: RawItem[]; items?: RawItem[] };
  const out: Weapon[] = [];
  for (const w of inv.wielded ?? []) {
    const t = w.template;
    if (!t?.id || t.item_type !== "weapon") continue;
    const q = t.qualities ?? [];
    out.push({ id: t.id, name: v.item_names[t.id] ?? t.name ?? t.id, melee: q.includes("melee"), missile: q.includes("missile") });
  }
  return out;
}

/** Flasks that can be thrown at a group: oil to burn, holy water for the undead. */
function flasksOf(m: MemberView): Weapon[] {
  const inv = m.inventory as { items?: RawItem[] };
  const out: Weapon[] = [];
  for (const i of inv.items ?? []) {
    const id = i.template?.id;
    if ((id === "oil_flask" || id === "holy_water") && !out.some((w) => w.id === id))
      out.push({ id, name: `${id === "oil_flask" ? "flask of oil" : "holy water"}${(i.quantity ?? 1) > 1 ? ` (${i.quantity})` : ""}`, melee: false, missile: true, thrown: true });
  }
  return out;
}

function nearest(groups: EncounterGroupView[]): EncounterGroupView | undefined {
  return [...groups].filter((g) => !g.fled && g.members.some((x) => x.status === "alive")).sort((a, b) => (a.distance_feet ?? Infinity) - (b.distance_feet ?? Infinity))[0];
}

/** Sensible orders for a member, best first: the first the preview accepts is the default. */
function defaultChoices(m: MemberView, v: PlayerView): Decl[] {
  const enc = v.encounter!;
  const g = nearest(enc.groups);
  const hold: Decl = { character_id: m.id, action: "hold" };
  if (!g) return [hold];
  const ws = weaponsOf(m, v);
  const melee = ws.find((w) => w.melee);
  const missile = ws.find((w) => w.missile && !w.melee);
  const out: Decl[] = [];
  if (enc.front_rank.includes(m.id) && melee) {
    out.push({ character_id: m.id, action: "attack", target_group_id: g.id, weapon_id: melee.id });
    // Melee reaches 5′: further off, a front-rank fighter closes in and strikes, or at least closes.
    out.push({ character_id: m.id, action: "attack", target_group_id: g.id, weapon_id: melee.id, move: "close" });
  }
  if (missile) out.push({ character_id: m.id, action: "attack", target_group_id: g.id, weapon_id: missile.id });
  if (enc.front_rank.includes(m.id) && melee) out.push({ character_id: m.id, action: "move", move: "close", target_group_id: g.id });
  out.push(hold);
  return out;
}

function defaultDecl(m: MemberView, v: PlayerView): Decl {
  return defaultChoices(m, v)[0]!;
}

// The board's state, from the view and then event by event --------------------------------------

interface GroupState {
  id: string;
  label: string;
  plural: string;
  family: string;
  distance: number;
  members: { id: string; helpless: boolean }[];
}
interface BoardState {
  ranks: string[][];
  front: Set<string>;
  groups: Map<string, GroupState>;
  dead: Set<string>;
}

function stateFrom(v: PlayerView | null): BoardState {
  const enc = v?.encounter;
  const groups = new Map<string, GroupState>();
  for (const g of enc?.groups ?? []) {
    if (g.fled) continue;
    groups.set(g.id, {
      id: g.id,
      label: g.label,
      plural: g.label_plural,
      family: g.family_id ?? g.label,
      distance: g.distance_feet ?? 0,
      members: g.members.filter((x) => x.status === "alive").map((x) => ({ id: x.id, helpless: !!(x as { helpless?: boolean }).helpless })),
    });
  }
  const dead = new Set((v?.party ?? []).filter((m) => m.conditions.includes("dead")).map((m) => m.id));
  const ranks = enc?.ranks?.length ? enc.ranks : [(v?.party ?? []).filter((m) => !dead.has(m.id)).map((m) => m.id)];
  return { ranks, front: new Set(enc?.front_rank ?? ranks[0] ?? []), groups, dead };
}

/** Apply one event to the board's state. Returns true when it moved something. */
function applyEvent(s: BoardState, e: GameEvent): boolean {
  switch (e.event_type) {
    case "battle_started": {
      const dist = e.group_distance_feet as Record<string, number>;
      const ids = e.group_member_ids as Record<string, string[]>;
      for (const [gid, members] of Object.entries(ids)) {
        const g = s.groups.get(gid);
        if (g) {
          g.distance = dist[gid] ?? g.distance;
          g.members = members.map((id) => g.members.find((x) => x.id === id) ?? { id, helpless: false });
        }
      }
      return true;
    }
    case "party_ranks_changed":
    case "member_moved":
    case "member_withdrew":
    case "group_moved": {
      if (Array.isArray(e.ranks)) s.ranks = e.ranks as string[][];
      if (Array.isArray(e.front_rank)) s.front = new Set(e.front_rank as string[]);
      if (e.event_type === "group_moved") {
        const g = s.groups.get(e.group_id as string);
        if (g && typeof e.distance_feet === "number") g.distance = e.distance_feet;
      }
      if (e.event_type === "member_moved") {
        const g = s.groups.get(e.group_id as string);
        if (g && typeof e.distance_feet === "number") g.distance = e.distance_feet;
      }
      return true;
    }
    case "party_line_moved": {
      for (const [gid, d] of Object.entries(e.group_distance_feet as Record<string, number>)) {
        const g = s.groups.get(gid);
        if (g) g.distance = d;
      }
      return true;
    }
    case "death": {
      const id = e.target_id as string;
      if (id.startsWith("character-")) s.dead.add(id);
      for (const g of s.groups.values()) g.members = g.members.filter((x) => x.id !== id);
      return true;
    }
    case "monster_fled":
    case "monsters_left_behind": {
      const ids = e.monster_ids as string[];
      const src = s.groups.get((e.source_group_id as string) ?? "");
      const moved = src ? src.members.filter((x) => ids.includes(x.id)) : ids.map((id) => ({ id, helpless: false }));
      if (src) src.members = src.members.filter((x) => !ids.includes(x.id));
      const gid = e.group_id as string;
      const existing = s.groups.get(gid);
      if (e.event_type === "monster_fled" && !src && existing) {
        if (typeof e.distance_feet === "number") existing.distance = e.distance_feet;
        return true;
      }
      s.groups.set(gid, {
        id: gid,
        label: e.label as string,
        plural: e.label_plural as string,
        family: src?.family ?? (e.label as string),
        distance: (e.distance_feet as number | null) ?? (src?.distance ?? 0) + 30,
        members: existing ? [...existing.members, ...moved] : moved,
      });
      return true;
    }
    case "monster_escaped":
      s.groups.delete(e.group_id as string);
      return true;
    case "condition_gained":
    case "condition_removed": {
      const c = e.condition as string;
      if (!["asleep", "paralysed", "petrified", "held"].includes(c)) return false;
      for (const g of s.groups.values()) for (const x of g.members) if (x.id === e.target_id) x.helpless = e.event_type === "condition_gained";
      return true;
    }
    default:
      return false;
  }
}

// Positions on the board --------------------------------------------------------------------------

function layout(s: BoardState): Map<string, { x: number; y: number }> {
  const at = new Map<string, { x: number; y: number }>();
  const rows = s.ranks.filter((r) => r.length);
  const gap = rows.length > 1 ? Math.min(46, 92 / (rows.length - 1)) : 0;
  rows.forEach((row, ri) => {
    row.forEach((id, i) => at.set(id, { x: W / 2 - 40 + (i - (row.length - 1) / 2) * 130, y: 372 + ri * gap }));
  });
  const groups = [...s.groups.values()].filter((g) => g.members.length);
  groups.forEach((g, gi) => {
    const cx = (W * (gi + 1)) / (groups.length + 1);
    const y = 318 - (Math.min(Math.max(g.distance, 0), 120) / 120) * 236;
    const per = Math.min(6, g.members.length);
    const span = Math.min(64, 300 / Math.max(1, groups.length) / Math.max(1, per - 1 || 1));
    g.members.forEach((m, i) => {
      const row = Math.floor(i / per);
      const col = i % per;
      const inRow = Math.min(per, g.members.length - row * per);
      at.set(m.id, { x: cx + (col - (inRow - 1) / 2) * span, y: y - row * 34 });
    });
    at.set(g.id, { x: cx, y });
  });
  return at;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// The screen --------------------------------------------------------------------------------------

export class Battle {
  private decls = new Map<string, Decl>();
  /** Members still on a default order, and which of their choices they're on. */
  private auto = new Map<string, number>();
  private active: string | null = null;
  private preview: BattleRoundPreview | null = null;
  private previewError: string | null = null;
  private previewSeq = 0;
  private round = -1;
  private playing = false;
  private skip = false;
  private svg: SVGSVGElement | null = null;
  private groundShown = "";
  private tokens = new Map<string, SVGGElement>();
  private state: BoardState = stateFrom(null);
  private names = new Map<string, string>();
  /** Members' hit points as the playback has reached them, for the roster. */
  private hpShown: Map<string, number> | null = null;
  /** What the last battle left behind, for the after-battle panel. */
  summary: { title: string; lines: string[] } | null = null;

  constructor(
    private game: Game,
    private board: HTMLElement,
    private redraw: () => void,
    /** Tells the play screen how much of the round's text to show while it plays back (0 to 1). */
    private progress: (fraction: number | null) => void,
  ) {}

  get busy() {
    return this.playing;
  }

  /** A member's hit points and death as the playback shows them, or null outside playback. */
  shownMember(id: string): { hp: number; dead: boolean } | null {
    const hp = this.hpShown?.get(id);
    return hp === undefined ? null : { hp, dead: this.state.dead.has(id) };
  }

  /** Called on every change of the game. */
  update(c: Change | null) {
    const v = this.game.view;
    if (!v) return;
    const events = (c?.outcome?.events ?? []) as GameEvent[];
    // A battle on the grid has its own screen; this one shows only what the battle left behind.
    if (v.mode === "tactical" || c?.viewBefore?.mode === "tactical") {
      if (events.some((e) => e.event_type === "battle_ended")) {
        this.state = stateFrom(null);
        this.collectSummary(events, c?.names ?? this.game.names);
      }
      this.drawBoard();
      return;
    }
    const fought = events.some((e) => e.event_type === "battle_round" || e.event_type === "battle_started" || e.event_type === "battle_ended");
    if (fought && c?.viewBefore) {
      this.collectSummary(events, c.names ?? this.game.names);
      void this.play(c.viewBefore, events, c.names ?? this.game.names);
      return;
    }
    if (v.mode === "battle") this.newRound();
    this.drawBoard();
  }

  /** Fresh orders when a new round (or a new battle) begins. */
  private newRound() {
    const v = this.game.view!;
    const r = v.encounter?.battle_round ?? 0;
    const declarers = v.encounter?.declarers ?? [];
    if (r === this.round && declarers.every((id) => this.decls.has(id))) return;
    this.round = r;
    const keep = new Map(this.decls);
    this.decls.clear();
    for (const id of declarers) {
      const m = v.party.find((p) => p.id === id);
      if (!m) continue;
      // Keep last round's order when it still makes sense; the preview will say if it doesn't.
      const prev = keep.get(id);
      if (prev && prev.action !== "cast" && prev.action !== "use_item" && !this.auto.has(id)) this.decls.set(id, { ...prev });
      else {
        this.decls.set(id, defaultDecl(m, v));
        this.auto.set(id, 0);
      }
    }
    if (!this.active || !declarers.includes(this.active)) this.active = declarers[0] ?? null;
    void this.check();
  }

  // Preview --------------------------------------------------------------------------------------

  private candidatesFor(id: string): BattleCandidateInput[] {
    const v = this.game.view!;
    const m = v.party.find((p) => p.id === id);
    const enc = v.encounter;
    if (!m || !enc) return [];
    const groups = enc.groups.filter((g) => !g.fled).map((g) => g.id);
    const monsters = enc.groups.filter((g) => !g.fled).flatMap((g) => g.members.filter((x) => x.status === "alive").map((x) => x.id));
    const party = v.party.filter((p) => !p.conditions.includes("dead")).map((p) => p.id);
    const out: BattleCandidateInput[] = [];
    if (!groups.length) return out;
    for (const w of weaponsOf(m, v)) {
      out.push({ declaration: { character_id: id, action: "attack", weapon_id: w.id }, target_field: "target_group_id", target_ids: groups });
      if (w.melee) out.push({ declaration: { character_id: id, action: "attack", weapon_id: w.id, move: "close" }, target_field: "target_group_id", target_ids: groups });
    }
    for (const f of flasksOf(m)) out.push({ declaration: { character_id: id, action: "use_item", item_id: f.id }, target_field: "target_group_id", target_ids: groups });
    for (const [spell, mode] of this.castable(m)) {
      if (mode.max_targets === 0) continue;
      const decl: Decl = { character_id: id, action: "cast", spell_id: spell.id, spell_mode: mode.key, reversed: spell.reversed };
      if (mode.target_group !== "none") out.push({ declaration: decl, target_field: "target_group_id", target_ids: groups });
      else out.push({ declaration: decl, target_field: "targets", target_ids: [...monsters, ...party].slice(0, 200) });
    }
    if (party.some((p) => v.party.find((x) => x.id === p)?.conditions.includes("asleep"))) out.push({ declaration: { character_id: id, action: "wake" }, target_field: "targets", target_ids: party });
    return out.slice(0, 64);
  }

  /** Memorized spells and their usages: one entry per distinct (spell, reversed) and usage. */
  private castable(m: MemberView) {
    const v = this.game.view!;
    const seen = new Set<string>();
    const out: [{ id: string; reversed: boolean; name: string }, NonNullable<PlayerView["spell_modes"][string]>[number]][] = [];
    for (const c of m.memorized_spells as { spell_id: string; reversed?: boolean }[]) {
      const key = `${c.spell_id}:${c.reversed ? 1 : 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const modes = (c.reversed ? v.reversed_spell_modes : v.spell_modes)[c.spell_id] ?? [];
      const name = (c.reversed ? v.reversed_spell_names : v.spell_names)[c.spell_id] ?? c.spell_id;
      for (const mode of modes) out.push([{ id: c.spell_id, reversed: !!c.reversed, name }, mode]);
    }
    return out;
  }

  private async check() {
    const v = this.game.view;
    const session = this.game.session;
    if (!v?.encounter || v.mode !== "battle" || !session) return;
    const seq = ++this.previewSeq;
    try {
      const p = await this.game.api.call("preview_battle_round", {
        path: { session_id: session.id },
        body: { declarations: [...this.decls.values()], candidates: this.active ? this.candidatesFor(this.active) : [] },
      });
      if (seq !== this.previewSeq) return;
      this.preview = p;
      this.previewError = null;
      // A default order the engine refuses gives way to the next choice.
      let moved = false;
      for (const [id, at] of this.auto) {
        if (!(p.rejections as Record<string, Rejection[]>)[id]?.length) continue;
        const m = v.party.find((x) => x.id === id);
        const choices = m ? defaultChoices(m, v) : [];
        if (at + 1 < choices.length) {
          this.auto.set(id, at + 1);
          this.decls.set(id, choices[at + 1]!);
          moved = true;
        }
      }
      if (moved) return void this.check();
    } catch (e) {
      if (seq !== this.previewSeq) return;
      this.preview = null;
      this.previewError = e instanceof Error ? e.message.replace(/^[a-z_]+: [a-z_]+: /, "") : String(e);
    }
    this.redraw();
  }

  private set(d: Decl) {
    this.decls.set(d.character_id, d);
    this.auto.delete(d.character_id);
    void this.check();
    this.redraw();
  }

  private judged(decl: Partial<Decl>, field: "target_group_id" | "targets") {
    const c = this.preview?.candidates.find((j) => {
      const d = j.candidate.declaration;
      return (
        j.candidate.target_field === field &&
        d.character_id === decl.character_id &&
        d.action === decl.action &&
        (d.weapon_id ?? null) === (decl.weapon_id ?? null) &&
        (d.spell_id ?? null) === (decl.spell_id ?? null) &&
        (d.spell_mode ?? null) === (decl.spell_mode ?? null) &&
        (d.item_id ?? null) === (decl.item_id ?? null) &&
        !!d.reversed === !!decl.reversed &&
        (d.move ?? null) === (decl.move ?? null)
      );
    });
    return c ? { rejections: c.rejections as Record<string, Rejection[]>, kinds: (c.attack_kinds ?? {}) as Record<string, string> } : null;
  }

  private async fight() {
    const v = this.game.view;
    if (!v?.encounter || this.playing) return;
    const declarations = v.encounter.declarers.map((id) => this.decls.get(id) ?? { character_id: id, action: "hold" as const });
    await this.game.send({ command_type: "resolve_battle_round", declarations } as AnyCommand);
  }

  // The orders panel -----------------------------------------------------------------------------

  ordersSheet(): HTMLElement[] {
    const v = this.game.view!;
    const enc = v.encounter;
    if (!enc || v.mode !== "battle") return [h("p", { class: "hint", textContent: "No battle." })];
    const names = this.game.names;
    const rej = (this.preview?.rejections ?? {}) as Record<string, Rejection[]>;
    const tabs = enc.declarers.map((id) => {
      const m = v.party.find((p) => p.id === id)!;
      const d = this.decls.get(id);
      const why = firstReason(rej[id], names);
      return h(
        "button",
        {
          type: "button",
          class: `order-tab ${id === this.active ? "on" : ""} ${why ? "bad" : ""}`,
          "aria-pressed": String(id === this.active),
          onclick: () => {
            this.active = id;
            void this.check();
            this.redraw();
          },
        },
        h("strong", { textContent: m.name }),
        h("small", { textContent: why ?? (d ? this.describe(d) : "No order") }),
      );
    });
    const blocked = enc.declarers.find((id) => rej[id]?.length);
    const fight = act("Fight!", this.previewError ?? (blocked ? `${names.get(blocked) ?? "Someone"}: ${firstReason(rej[blocked], names)}` : null), () => this.fight(), "primary");
    const head = h(
      "div",
      { class: "orders-head" },
      h("span", { class: "hint", textContent: `Round ${(enc.battle_round ?? 0) + 1}${enc.party_free_round ? " · the party acts freely" : ""}` }),
      act("Everyone: default orders", null, () => {
        for (const id of enc.declarers) {
          const m = v.party.find((p) => p.id === id);
          if (m) {
            this.decls.set(id, defaultDecl(m, v));
            this.auto.set(id, 0);
          }
        }
        void this.check();
        this.redraw();
      }),
      fight,
    );
    const m = this.active ? v.party.find((p) => p.id === this.active) : null;
    return [head, h("div", { class: "order-tabs" }, ...tabs), m ? this.memberOrders(m) : h("p", { class: "hint", textContent: "Nobody can act this round." })];
  }

  private describe(d: Decl): string {
    const v = this.game.view!;
    const names = this.game.names;
    const target = d.target_group_id ? (names.get(d.target_group_id) ?? "them") : d.targets?.length ? d.targets.map((t) => names.get(t) ?? t).join(", ") : "";
    switch (d.action) {
      case "attack": {
        const w = d.weapon_id ? (v.item_names[d.weapon_id] ?? d.weapon_id) : "weapon";
        return `${d.move === "close" ? "Close in and attack" : "Attack"} ${target}${d.back_stab ? " (back-stab)" : ""} · ${w}`;
      }
      case "cast":
        return `Cast ${(d.reversed ? v.reversed_spell_names : v.spell_names)[d.spell_id ?? ""] ?? d.spell_id}${target ? ` at ${target}` : ""}`;
      case "turn_undead":
        return "Turn undead";
      case "move":
        return d.move === "close" ? `Close in${target ? ` on ${target}` : ""}` : d.move === "retreat" ? "Retreat" : "Fighting withdrawal";
      case "hide":
        return "Hide in shadows";
      case "wake":
        return `Wake ${target}`;
      case "use_item":
        if (d.item_id === "oil_flask" || d.item_id === "holy_water") return `Throw ${d.item_id === "oil_flask" ? "oil" : "holy water"} at ${target}`;
        return `Use ${v.item_names[d.item_id ?? ""] ?? "item"}${target ? ` on ${target}` : ""}`;
      default:
        return "Hold";
    }
  }

  private memberOrders(m: MemberView): HTMLElement {
    const v = this.game.view!;
    const enc = v.encounter!;
    const names = this.game.names;
    const cur = this.decls.get(m.id);
    const groups = enc.groups.filter((g) => !g.fled && g.members.some((x) => x.status === "alive"));
    const on = (d: Partial<Decl>) =>
      !!cur && cur.action === d.action && (cur.weapon_id ?? null) === (d.weapon_id ?? null) && (cur.spell_id ?? null) === (d.spell_id ?? null) && (cur.spell_mode ?? null) === (d.spell_mode ?? null) && (cur.move ?? null) === (d.move ?? null);
    const sections: HTMLElement[] = [];
    const btn = (label: string, why: string | null, decl: Decl, picked: boolean) => act(label, why, () => this.set(decl), picked ? "small primary" : "small");
    const groupLabel = (g: EncounterGroupView) => `${g.count} ${g.count === 1 ? g.label : g.label_plural} · ${g.member_distance_feet[m.id] ?? g.distance_feet}′`;

    // Attacks, one line per weapon (and per close-in for a melee weapon from behind).
    const attacks: HTMLElement[] = [];
    for (const w of weaponsOf(m, v)) {
      for (const move of w.melee ? [null, "close" as const] : [null]) {
        const base: Decl = { character_id: m.id, action: "attack", weapon_id: w.id, ...(move ? { move } : {}) };
        const j = this.judged(base, "target_group_id");
        const label = `${move ? "Close in · " : ""}${w.name}`;
        attacks.push(
          h(
            "div",
            { class: "order-line" },
            h("span", { class: "what", textContent: label }),
            ...groups.map((g) => {
              const why = j ? firstReason(j.rejections[g.id], names) : null;
              const kind = j?.kinds[g.id];
              const decl = { ...base, target_group_id: g.id, ...(cur?.back_stab && on(base) ? { back_stab: true } : {}) };
              return btn(`${groupLabel(g)}${kind ? ` · ${kind}` : ""}`, why, decl, on(base) && cur?.target_group_id === g.id);
            }),
          ),
        );
      }
    }
    for (const f of flasksOf(m)) {
      const base: Decl = { character_id: m.id, action: "use_item", item_id: f.id };
      const j = this.judged(base, "target_group_id");
      attacks.push(
        h(
          "div",
          { class: "order-line" },
          h("span", { class: "what", textContent: `Throw ${f.name}` }),
          ...groups.map((g) => btn(groupLabel(g), j ? firstReason(j.rejections[g.id], names) : null, { ...base, target_group_id: g.id }, cur?.action === "use_item" && cur.item_id === f.id && cur.target_group_id === g.id)),
        ),
      );
    }
    if (attacks.length) {
      const stab = enc.can_back_stab.includes(m.id);
      const blade = weaponsOf(m, v).find((w) => w.melee);
      const target = nearest(enc.groups);
      const stabbing = (on: boolean): Decl =>
        cur?.action === "attack" && cur.weapon_id === blade?.id
          ? { ...cur, back_stab: on }
          : { character_id: m.id, action: "attack", weapon_id: blade?.id, target_group_id: target?.id, move: "close", back_stab: on };
      sections.push(
        h(
          "div",
          { class: "item wide" },
          h("strong", { textContent: "Attack" }),
          ...attacks,
          stab && blade && target
            ? h("label", { class: "check" }, h("input", { type: "checkbox", checked: !!cur?.back_stab, onchange: (e: Event) => this.set(stabbing((e.target as HTMLInputElement).checked)) }), ` Back-stab with the ${blade.name} (hidden: +4 to hit, double damage)`)
            : null,
        ),
      );
    }

    // Spells.
    const spells: HTMLElement[] = [];
    for (const [spell, mode] of this.castable(m)) {
      const base: Decl = { character_id: m.id, action: "cast", spell_id: spell.id, spell_mode: mode.key, reversed: spell.reversed };
      const label = `${spell.name}${this.castable(m).filter(([s]) => s.id === spell.id).length > 1 ? ` · ${mode.display_name}` : ""}`;
      const range = (spell.reversed ? v.reversed_spell_range_texts : v.spell_range_texts)[spell.id];
      const line = h("div", { class: "order-line" }, h("span", { class: "what", textContent: label, title: range ?? "" }));
      if (mode.max_targets === 0) {
        line.append(btn("Cast", null, base, on(base)));
      } else if (mode.target_group !== "none") {
        const j = this.judged(base, "target_group_id");
        for (const g of groups) line.append(btn(groupLabel(g), j ? firstReason(j.rejections[g.id], names) : null, { ...base, target_group_id: g.id }, on(base) && cur?.target_group_id === g.id));
        if (mode.target_group === "optional" && mode.min_targets === 0) line.append(btn("On the party", null, base, on(base) && !cur?.target_group_id));
      } else {
        const j = this.judged(base, "targets");
        const ok = j ? Object.entries(j.rejections).filter(([, r]) => !r.length).map(([id]) => id) : [];
        const missiles = mode.one_target_per_missile ? ((m.mode_missile_counts as Record<string, Record<string, number>>)[spell.id]?.[mode.key] ?? 1) : 0;
        if (missiles) {
          // One missile per target: aim them all at one creature, or spread them over a group.
          for (const g of groups) {
            const ids = g.members.filter((x) => x.status === "alive" && ok.includes(x.id)).map((x) => x.id);
            if (!ids.length) continue;
            const spread = Array.from({ length: missiles }, (_, i) => ids[i % ids.length]!);
            line.append(btn(`${missiles > 1 ? `${missiles} missiles at ` : ""}${groupLabel(g)}`, null, { ...base, targets: spread }, on(base) && cur?.targets?.join() === spread.join()));
          }
        } else {
          for (const id of ok.slice(0, 12)) line.append(btn(names.get(id) ?? id, null, { ...base, targets: [id] }, on(base) && cur?.targets?.[0] === id));
          if (!ok.length) line.append(h("span", { class: "why", textContent: j ? "No target in reach." : "Checking…" }));
        }
      }
      spells.push(line);
    }
    if (spells.length) sections.push(h("div", { class: "item wide" }, h("strong", { textContent: "Cast" }), ...spells));

    // Everything else.
    const other: HTMLElement[] = [];
    const turnRej = (enc.turn_undead_rejections as Record<string, Rejection[]>)[m.id];
    if (turnRej && !turnRej.some((r) => r.code === "magic.turning.not_a_turner")) other.push(btn("Turn undead", firstReason(turnRej, names), { character_id: m.id, action: "turn_undead" }, cur?.action === "turn_undead"));
    if (enc.can_hide.includes(m.id)) other.push(btn("Hide in shadows", null, { character_id: m.id, action: "hide" }, cur?.action === "hide"));
    const sleepers = v.party.filter((p) => p.id !== m.id && p.conditions.includes("asleep"));
    for (const s of sleepers) other.push(btn(`Wake ${s.name}`, null, { character_id: m.id, action: "wake", targets: [s.id] }, cur?.action === "wake" && cur.targets?.[0] === s.id));
    for (const t of carriedBy(m, v).filter((x) => x.kind === "magic_item" && x.where === "pack"))
      other.push(btn(`Use ${t.name}`, null, { character_id: m.id, action: "use_item", item_id: t.ref }, cur?.action === "use_item" && cur.item_id === t.ref));
    for (const g of groups) other.push(btn(`Close in on ${groupLabel(g)}`, null, { character_id: m.id, action: "move", move: "close", target_group_id: g.id }, on({ action: "move", move: "close" }) && cur?.target_group_id === g.id));
    other.push(btn("Fighting withdrawal", null, { character_id: m.id, action: "move", move: "fighting_withdrawal" }, on({ action: "move", move: "fighting_withdrawal" })));
    other.push(btn("Retreat", null, { character_id: m.id, action: "move", move: "retreat" }, on({ action: "move", move: "retreat" })));
    other.push(btn("Hold", null, { character_id: m.id, action: "hold" }, cur?.action === "hold"));
    sections.push(h("div", { class: "item wide" }, h("strong", { textContent: "Other" }), h("div", { class: "acts" }, ...other)));

    const why = firstReason(((this.preview?.rejections ?? {}) as Record<string, Rejection[]>)[m.id], names);
    return h(
      "div",
      { class: "grid orders" },
      h("p", { class: `item wide order-now ${why ? "bad" : ""}`, textContent: `${m.name}: ${cur ? this.describe(cur) : "no order"}${why ? `. ${why}` : ""}` }),
      ...sections,
    );
  }

  // The board ------------------------------------------------------------------------------------

  private ensureSvg() {
    if (this.svg) return this.svg;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "board");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.innerHTML = `<defs>
      <radialGradient id="bd-floor" cx="50%" cy="85%" r="80%"><stop offset="0" stop-color="#3a3350"/><stop offset="1" stop-color="#14121f"/></radialGradient>
      <filter id="bd-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
    </defs>
    <g class="bd-ground"></g>
    <g class="bd-grid" stroke="rgba(255,255,255,.05)">${Array.from({ length: 9 }, (_, i) => `<line x1="${W / 2 + (i - 4) * 60}" y1="40" x2="${W / 2 + (i - 4) * 180}" y2="${H}"/>`).join("")}${Array.from({ length: 6 }, (_, i) => `<line x1="0" y1="${82 + i * 59}" x2="${W}" y2="${82 + i * 59}"/>`).join("")}</g>
    <line class="bd-line" x1="40" y1="346" x2="${W - 40}" y2="346"/>
    <text class="bd-line-label" x="48" y="340">party line</text>
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="18" class="bd-border"/>
    <g class="bd-labels"></g><g class="bd-tokens"></g><g class="bd-fx"></g>`;
    this.board.replaceChildren(svg, h("div", { class: "bd-banner", hidden: true }), h("div", { class: "bd-skip", hidden: true, textContent: "Click to skip" }));
    this.board.addEventListener("click", () => {
      if (this.playing) this.skip = true;
    });
    this.svg = svg;
    this.groundShown = "";
    this.tokens.clear();
    return svg;
  }

  /** The board's background: open ground under the sky, or a dungeon floor. */
  private ground(): string {
    const v = this.game.view;
    const outdoors = v ? currentLevel(v)?.light === "open_sky" : false;
    return battleBackdrop(outdoors ? "wilderness" : "dungeon", W, H, v?.hour ?? 12);
  }

  private banner(text: string | null) {
    const b = this.board.querySelector<HTMLElement>(".bd-banner");
    if (!b) return;
    b.hidden = !text;
    b.textContent = text ?? "";
  }

  /** Draw the board from the view, unless a round is playing back. */
  drawBoard() {
    const v = this.game.view;
    const show = !!v && (v.mode === "battle" || this.playing || !!this.summary);
    this.board.hidden = !show;
    if (!show || this.playing) return;
    if (v!.mode === "battle") {
      this.state = stateFrom(v);
      this.names = this.game.names;
    }
    this.render();
    this.drawSummary();
  }

  private render() {
    const svg = this.ensureSvg();
    const ground = this.ground();
    if (ground !== this.groundShown) {
      svg.querySelector(".bd-ground")!.innerHTML = ground;
      this.groundShown = ground;
    }
    const v = this.game.view!;
    const s = this.state;
    const at = layout(s);
    const tokens = svg.querySelector(".bd-tokens")!;
    const labels = svg.querySelector(".bd-labels")!;
    const live = new Set<string>();
    const active = this.active;
    const cur = active ? this.decls.get(active) : null;
    // Party members.
    for (const row of s.ranks)
      for (const id of row) {
        const m = v.party.find((p) => p.id === id);
        if (!m) continue;
        live.add(id);
        const g = this.token(tokens, id, () => this.memberToken(m));
        const p = at.get(id)!;
        g.style.transform = `translate(${p.x}px, ${p.y}px)`;
        g.classList.toggle("front", s.front.has(id));
        const hpNow = this.hpShown?.get(id) ?? m.current_hp;
        g.classList.toggle("dead", s.dead.has(id) || (!this.hpShown && m.current_hp <= 0));
        g.classList.toggle("active", id === active && v.mode === "battle" && !this.playing);
        const pct = m.max_hp ? Math.max(0, hpNow) / m.max_hp : 0;
        const bar = g.querySelector<SVGRectElement>("[data-role=fill]");
        bar?.setAttribute("width", String(Math.round(44 * pct)));
        bar?.classList.toggle("low", pct < 0.34);
      }
    // Monster groups.
    labels.replaceChildren();
    for (const grp of s.groups.values()) {
      if (!grp.members.length) continue;
      const p = at.get(grp.id)!;
      const targeted = cur?.target_group_id === grp.id || grp.members.some((x) => cur?.targets?.includes(x.id));
      const t = document.createElementNS(SVG, "text");
      t.setAttribute("x", String(p.x));
      t.setAttribute("y", String(p.y - 50 - Math.floor((grp.members.length - 1) / 6) * 34));
      t.setAttribute("class", `bd-glabel ${targeted ? "targeted" : ""}`);
      t.textContent = `${grp.members.length} ${grp.members.length === 1 ? grp.label : grp.plural} · ${grp.distance}′`;
      labels.append(t);
      grp.members.forEach((x, i) => {
        live.add(x.id);
        const g = this.token(tokens, x.id, () => this.monsterToken(grp.family, this.names.get(x.id) ?? `${grp.label} ${i + 1}`));
        const q = at.get(x.id)!;
        g.style.transform = `translate(${q.x}px, ${q.y}px)`;
        g.classList.toggle("helpless", x.helpless);
        g.classList.toggle("targeted", !!targeted);
        g.onclick = () => this.clickGroup(grp.id);
      });
    }
    for (const [id, g] of this.tokens)
      if (!live.has(id)) {
        g.remove();
        this.tokens.delete(id);
      }
  }

  /** Clicking a group on the board aims the active member's current kind of action at it. */
  private clickGroup(gid: string) {
    const v = this.game.view;
    if (!v || v.mode !== "battle" || this.playing || !this.active) return;
    const m = v.party.find((p) => p.id === this.active);
    if (!m) return;
    const cur = this.decls.get(m.id);
    if (cur?.action === "attack" || (cur?.action === "cast" && cur.target_group_id)) this.set({ ...cur, target_group_id: gid });
    else {
      const d = defaultDecl(m, v);
      const w = weaponsOf(m, v)[0];
      this.set(d.action === "attack" ? { ...d, target_group_id: gid } : w ? { character_id: m.id, action: "attack", weapon_id: w.id, target_group_id: gid } : d);
    }
  }

  private token(parent: Element, id: string, make: () => SVGGElement) {
    let g = this.tokens.get(id);
    if (!g) {
      g = make();
      g.dataset.id = id;
      parent.append(g);
      this.tokens.set(id, g);
    }
    return g;
  }

  private memberToken(m: MemberView): SVGGElement {
    const icon = iconSvg(lookFor(m.name), m.class_id, 44).replace("<svg ", '<svg x="-22" y="-22" ');
    const g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "tok member");
    g.innerHTML = `<g class="body">
      <circle class="ring" r="25" />
      ${spriteUse(icon)}
      <path class="x" d="M-12 -12 L12 12 M12 -12 L-12 12"/>
    </g>
    <text class="name" x="28" y="1">${escapeXml(m.name)}</text>
    <g class="hp" transform="translate(28 6)"><rect width="44" height="4" rx="2"/><rect class="fill" data-role="fill" width="44" height="4" rx="2"/></g>`;
    return g;
  }

  private monsterToken(family: string, name: string): SVGGElement {
    const g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "tok monster");
    g.innerHTML = `<g class="body">
      <circle class="ring" r="23"/>
      ${spriteUse(monsterIcon(family, 40).replace("<svg ", '<svg x="-20" y="-20" '))}
      <text class="zz" x="14" y="-14">z</text>
    </g><title>${escapeXml(name)}</title>`;
    return g;
  }

  // Playback -------------------------------------------------------------------------------------

  private pos(id: string): { x: number; y: number } | null {
    const g = this.tokens.get(id);
    if (!g) return null;
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(g.style.transform);
    return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
  }

  private float(id: string, text: string, cls: string) {
    const p = this.pos(id);
    if (!p || this.skip) return;
    const t = document.createElementNS(SVG, "text");
    t.setAttribute("x", String(p.x));
    t.setAttribute("y", String(p.y - 4));
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("class", `fx-text ${cls}`);
    t.textContent = text;
    this.svg!.querySelector(".bd-fx")!.append(t);
    t.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-26px)", opacity: 0 }], { duration: 900, easing: "ease-out" }).onfinish = () => t.remove();
  }

  private burst(id: string, cls: string) {
    const p = this.pos(id);
    if (!p || this.skip) return;
    const c = document.createElementNS(SVG, "circle");
    c.setAttribute("cx", String(p.x));
    c.setAttribute("cy", String(p.y));
    c.setAttribute("r", "26");
    c.setAttribute("class", `fx-burst ${cls}`);
    this.svg!.querySelector(".bd-fx")!.append(c);
    c.animate([{ transform: "scale(.4)", opacity: 0.9 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 600, easing: "ease-out" }).onfinish = () => c.remove();
    c.style.transformOrigin = `${p.x}px ${p.y}px`;
    c.style.transformBox = "view-box";
  }

  private shot(from: string, to: string, cls: string) {
    const a = this.pos(from);
    const b = this.pos(to);
    if (!a || !b || this.skip) return;
    const c = document.createElementNS(SVG, "circle");
    c.setAttribute("r", cls === "spell" ? "6" : "3.5");
    c.setAttribute("class", `fx-shot ${cls}`);
    this.svg!.querySelector(".bd-fx")!.append(c);
    c.animate([{ transform: `translate(${a.x}px, ${a.y}px)` }, { transform: `translate(${b.x}px, ${b.y}px)` }], { duration: 320, easing: "ease-in" }).onfinish = () => c.remove();
  }

  /** A spell's art at a token: it swells in and fades. */
  private spellAt(id: string, markup: string, duration = 700) {
    const p = this.pos(id);
    if (!p || this.skip) return;
    const g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "fx-spell");
    g.innerHTML = markup;
    this.svg!.querySelector(".bd-fx")!.append(g);
    g.animate(
      [
        { transform: `translate(${p.x}px, ${p.y}px) scale(.3)`, opacity: 0.2 },
        { transform: `translate(${p.x}px, ${p.y}px) scale(1.05)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${p.x}px, ${p.y}px) scale(1.25)`, opacity: 0 },
      ],
      { duration, easing: "ease-out" },
    ).onfinish = () => g.remove();
  }

  /** A spell's projectile flying from the caster to a target. */
  private spellShot(from: string, to: string, markup: string) {
    const a = this.pos(from);
    const b = this.pos(to);
    if (!a || !b || this.skip) return;
    const g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "fx-spell");
    g.innerHTML = markup;
    this.svg!.querySelector(".bd-fx")!.append(g);
    g.animate([{ transform: `translate(${a.x}px, ${a.y}px)` }, { transform: `translate(${b.x}px, ${b.y}px)` }], { duration: 340, easing: "ease-in" }).onfinish = () => g.remove();
  }

  private lunge(from: string, to: string) {
    const a = this.pos(from);
    const b = this.pos(to);
    const body = this.tokens.get(from)?.querySelector<SVGGElement>(".body");
    if (!a || !b || !body || this.skip) return;
    const dx = (b.x - a.x) * 0.35;
    const dy = (b.y - a.y) * 0.35;
    body.animate([{ transform: "translate(0,0)" }, { transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0,0)" }], { duration: 360, easing: "ease-in-out" });
  }

  private flash(id: string) {
    const body = this.tokens.get(id)?.querySelector<SVGGElement>(".body");
    if (!body || this.skip) return;
    body.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 300 });
  }

  private async play(before: PlayerView, events: GameEvent[], names: Map<string, string>) {
    this.playing = true;
    this.skip = false;
    this.progress(0);
    this.board.querySelector<HTMLElement>(".bd-skip")?.removeAttribute("hidden");
    this.board.hidden = false;
    this.names = names;
    this.state = stateFrom(before);
    this.hpShown = new Map(before.party.map((m) => [m.id, m.current_hp]));
    this.redraw();
    this.render();
    const visible = events.length || 1;
    let i = 0;
    for (const e of events) {
      i++;
      this.progress(i / visible);
      const ms = await this.show(e, names);
      if (ms && !this.skip) await wait(ms);
    }
    this.progress(null);
    this.hpShown = null;
    this.banner(null);
    this.board.querySelector<HTMLElement>(".bd-skip")?.setAttribute("hidden", "");
    this.playing = false;
    this.skip = false;
    const v = this.game.view!;
    if (v.mode === "battle") {
      this.round = -1;
      this.newRound();
    }
    this.redraw();
    this.drawBoard();
  }

  /** Show one event; returns how long to dwell on it. */
  private async show(e: GameEvent, names: Map<string, string>): Promise<number> {
    const n = (id: unknown) => names.get(String(id)) ?? String(id);
    if (applyEvent(this.state, e)) this.render();
    switch (e.event_type) {
      case "battle_started":
        this.banner("Battle!");
        return 700;
      case "battle_round":
        this.banner(`Round ${String(e.round)}`);
        return 550;
      case "initiative_rolled": {
        const entries = (e.entries as { key: string; total: number }[]) ?? [];
        const party = entries.find((x) => x.key === "party")?.total;
        const foes = entries.find((x) => x.key === "monsters")?.total;
        this.banner(party != null && foes != null ? (party >= foes ? `Initiative: the party ${party}, monsters ${foes}` : `Initiative: monsters ${foes}, the party ${party}`) : "Initiative");
        return 700;
      }
      case "attack_rolled": {
        const hit = String(e.code).endsWith(".hit") || e.code === "combat.attack.auto_hit";
        if (e.missile) this.shot(String(e.attacker_id), String(e.defender_id), "arrow");
        else this.lunge(String(e.attacker_id), String(e.defender_id));
        await wait(this.skip ? 0 : 260);
        if (hit) this.flash(String(e.defender_id));
        else this.float(String(e.defender_id), "miss", "miss");
        return 260;
      }
      case "damage_dealt":
        this.float(String(e.target_id), `−${String(e.amount)}`, "dmg");
        this.redrawMemberHp(String(e.target_id), -Number(e.amount));
        return 380;
      case "healing_applied":
        this.float(String(e.target_id), `+${String(e.amount)}`, "heal");
        this.burst(String(e.target_id), "heal");
        this.redrawMemberHp(String(e.target_id), Number(e.amount));
        return 420;
      case "spell_declared":
        this.burst(String(e.caster_id), "spell");
        return 300;
      case "spell_cast": {
        const fx = fxFor(String(e.spell_id));
        this.spellAt(String(e.caster_id), castFlare(fx), 520);
        const targets = (e.target_ids as string[]) ?? [];
        if (fx.travels) {
          for (const t of targets) this.spellShot(String(e.caster_id), t, projectile(fx));
          await wait(this.skip ? 0 : 340);
        }
        for (const t of targets.length ? targets : [String(e.caster_id)]) this.spellAt(t, impact(fx), 760);
        this.banner(`${n(e.caster_id)} casts ${this.game.view?.spell_names[String(e.spell_id)] ?? String(e.spell_id).replace(/_/g, " ")}`);
        return 650;
      }
      case "spell_disrupted":
        this.float(String(e.caster_id), "disrupted", "miss");
        return 450;
      case "saving_throw_rolled": {
        const saved = e.roll != null && e.required != null && Number(e.roll) + Number(e.modifier ?? 0) >= Number(e.required);
        this.float(String(e.target_id), saved ? "saved" : "fails save", saved ? "heal" : "dmg");
        return 350;
      }
      case "condition_gained":
        if (e.condition === "dead") return 0;
        this.float(String(e.target_id), String(e.condition).replace(/_/g, " "), "cond");
        return 380;
      case "death":
        this.burst(String(e.target_id), "death");
        if (String(e.target_id).startsWith("character-")) this.redraw();
        return 420;
      case "undead_turned":
        this.burst(String(e.caster_id), "holy");
        for (const id of (e.affected_ids as string[]) ?? []) this.burst(id, "holy");
        this.banner(`${n(e.caster_id)} turns undead`);
        return 650;
      case "morale_checked":
        this.banner(`Morale: ${e.held === false ? "they break!" : "they stand firm"}`);
        return 650;
      case "monster_fled":
        this.banner(`${capital(String(e.count ?? ""))} ${e.count === 1 ? String(e.label) : String(e.label_plural)} flee${e.count === 1 ? "s" : ""}!`);
        return 650;
      case "monster_escaped":
        this.banner(`The ${String(e.label_plural)} get away`);
        return 600;
      case "declaration_fizzled":
        this.float(String(e.actor_id), "no target", "miss");
        return 350;
      case "group_moved":
      case "member_moved":
      case "member_withdrew":
      case "party_line_moved":
      case "party_ranks_changed":
      case "monsters_left_behind":
        return 380;
      case "battle_ended":
        this.banner(String(e.code).endsWith("victory") ? "Victory!" : String(e.code).endsWith("defeat") ? "The party falls" : "The battle ends");
        return 900;
      case "monster_revealed":
        this.banner(`It's ${String(e.display_name)}!`);
        return 700;
      default:
        return 0;
    }
  }

  /** Keep a member's bar, and the roster, in step with the damage played so far. */
  private redrawMemberHp(id: string, by: number) {
    const m = this.game.view?.party.find((p) => p.id === id);
    if (!m || !this.hpShown) return;
    const hp = Math.min(m.max_hp, (this.hpShown.get(id) ?? m.current_hp) + by);
    this.hpShown.set(id, hp);
    const bar = this.tokens.get(id)?.querySelector<SVGRectElement>("[data-role=fill]");
    const pct = Math.max(0, hp) / Math.max(1, m.max_hp);
    bar?.setAttribute("width", String(Math.round(44 * pct)));
    bar?.classList.toggle("low", pct < 0.34);
    this.redraw();
  }

  // After the battle -----------------------------------------------------------------------------

  private collectSummary(events: GameEvent[], names: Map<string, string>) {
    const ended = events.find((e) => e.event_type === "battle_ended");
    if (!ended || String(ended.code).endsWith("defeat")) return;
    const lines: string[] = [];
    for (const e of events) {
      if (e.event_type === "monster_defeated") continue;
      if (e.event_type === "xp_awarded") lines.push(`${names.get(String(e.character_id)) ?? "?"} gains ${String(e.modified_award)} XP.`);
      if (e.event_type === "leveled_up") lines.push(named(`${String(e.character_id)} reaches level ${String((e as { level?: number }).level ?? "")}.`, names));
      if (e.event_type === "loot_dropped") {
        const lootNames = e.item_names as Record<string, string>;
        const counts = new Map<string, number>();
        for (const id of (e.item_ids as string[]) ?? []) counts.set(lootNames[id] ?? id, (counts.get(lootNames[id] ?? id) ?? 0) + 1);
        const things = [...counts].map(([name, k]) => (k > 1 ? `${name} ×${k}` : name));
        if (Number(e.coins_gp_value)) things.push(`coins worth ${String(e.coins_gp_value)} gp`);
        if (things.length) lines.push(`Left behind: ${things.join(", ")}. Look to take it.`);
      }
      if (e.event_type === "monster_revealed") lines.push(`It was ${String(e.display_name)}.`);
    }
    const end = events.find((e) => e.event_type === "encounter_ended");
    const outcome = String(end?.outcome ?? "victory");
    this.summary = { title: outcome === "victory" ? "Victory!" : outcome === "fled" || outcome === "evaded" ? "Away from the fight" : "The battle is over", lines: lines.length ? lines : ["The way is clear."] };
  }

  private drawSummary() {
    let panel = this.board.querySelector<HTMLElement>(".bd-summary");
    if (!this.summary || this.playing || this.game.view?.mode === "battle") {
      panel?.remove();
      return;
    }
    panel ??= this.board.appendChild(h("div", { class: "bd-summary scene center" }));
    panel.replaceChildren(
      h("h2", { textContent: this.summary.title }),
      ...this.summary.lines.map((l) => h("p", { textContent: l })),
      h(
        "div",
        { class: "actions" },
        act("Continue", null, () => {
          this.summary = null;
          this.drawBoard();
          this.redraw();
        }, "primary"),
      ),
    );
  }
}

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function escapeXml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
