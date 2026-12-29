// Set pieces in play (module/setpiece.ts): when a keyed encounter opens in an area the module gave a
// hand-made battlefield, send it to osrlib with `set_battlefield`, so the battle is fought there and
// not on the field osrlib builds from the map. Only the referee view says which area an encounter is
// keyed to, so it's read once per encounter, not on every change.
//
// In the open (WILDERNESS-PLAN W3) every meeting gets a field: one the module drew for the place, or one
// made for the country (module/battleground.ts). The country is the one on the party's own map. A lost
// party fights where it believes it is, so the ground never gives away where it really stands.
import type { AnyCommand } from "../engine/api";
import type { PlayerView } from "../engine/api";
import { battleground, type Feature, MAX_GAP, type Place } from "../module/battleground";
import { type CompiledSetPiece, compileSetPiece, setBattlefieldCommand, type SetPiece, setPieceProblems } from "../module/setpiece";
import type { Sidecar, WorldDressing } from "../module/sidecar";
import type { Game } from "./store";

interface EncounterState {
  kind: string;
  area_ref: string | null;
  supplied_field: { battlefield: { width: number; height: number; blocked?: (readonly [number, number])[] } } | null;
}

/** What a mark on the map says about the ground around it. */
const FEATURES: Record<string, Feature> = { camp: "camp", ruin: "ruins", fort: "ruins", keep: "ruins", temple: "ruins", tower: "ruins", stones: "stones" };

/** The country the party believes it's in, as its map has it. */
export function placeOf(v: PlayerView, dress: WorldDressing | undefined): Place {
  const at = v.travel?.at;
  const hex = v.travel?.chart.hexes.find((x) => x.at === at);
  if (!hex) return { terrain: "clear" };
  const kinds = new Set(hex.routes.map((r) => r.kind));
  const marks = [dress?.places?.[hex.name], ...(v.travel?.chart.sites ?? []).filter((s) => s.at === at).map((s) => dress?.sites?.[s.dungeon_id])];
  const town = !!hex.town_id;
  return {
    terrain: hex.terrain === "water" ? "clear" : town && hex.terrain !== "city" ? "settled" : hex.terrain,
    way: kinds.has("road") ? "road" : kinds.has("trail") ? "trail" : null,
    river: kinds.has("river"),
    bridge: marks.includes("bridge"),
    shore: hex.shore.length > 0,
    feature: marks.map((m) => FEATURES[m ?? ""]).find((f) => !!f) ?? null,
  };
}

/** The field the module drew for where the party stands, or null. A hex's own field waits until the party isn't lost. */
export function drawnField(v: PlayerView, dress: WorldDressing | undefined, lost: boolean, called: string | null = null): SetPiece | null {
  const fields = dress?.battlefields;
  const at = v.travel?.at;
  if (!fields || !at) return null;
  const hex = v.travel!.chart.hexes.find((x) => x.at === at);
  const sites = v.travel!.chart.sites.filter((s) => s.at === at);
  const keys = [called ? `event:${called}` : "", hex?.name ? `place:${hex.name}` : "", ...sites.map((s) => `site:${s.dungeon_id}`), hex?.town_id ? `town:${hex.town_id}` : "", lost ? "" : `hex:${at}`];
  const sp = keys.map((k) => fields[k]).find((f) => !!f);
  return sp?.ground && !setPieceProblems(sp).length ? sp : null;
}

/** How many squares apart the two sides start: as far as they are when the fight reaches the grid. */
export function gapOf(v: PlayerView): number {
  const near = Math.min(...(v.encounter?.groups ?? []).filter((g) => !g.fled && g.count > 0).map((g) => g.distance_feet ?? Infinity));
  return Math.max(1, Math.min(MAX_GAP, Math.ceil(near / 5)));
}

export class SetPieces {
  /** The set piece the current battle is fought on, to draw its props; null on a field from the map. */
  active: { ref: string; piece: CompiledSetPiece; ground?: SetPiece["ground"] } | null = null;
  private checked = "";
  /** The field an event called for, for the next meeting in the open. */
  private called: { field: string; group: string | null } | null = null;

  constructor(
    private game: Game,
    private sidecar: () => Sidecar | null,
    /** Whether this session's module has been read. Until it has, there is no telling what it drew. */
    private ready: () => boolean = () => true,
    /** The ship's deck, when the fight is at sea (module/ship-deck.ts). */
    private deck: (seed: string) => SetPiece | null = () => null,
  ) {}

  /** An event says where the next meeting in the open is fought. */
  call(field: string) {
    this.called = { field, group: null };
  }

  /** After every change: send the encounter's set piece once, and learn whether the battle is on one. True if that changed. */
  async update(): Promise<boolean> {
    const was = this.active;
    if (this.ready()) await this.check();
    else this.active = null;
    return this.active !== was;
  }

  private async check(): Promise<void> {
    const v = this.game.view;
    const sid = this.game.session?.id;
    if (v && sid && v.location.kind === "wilderness") return this.inTheOpen(v, sid);
    const pieces = this.sidecar()?.set_pieces;
    if (!v || !sid || !pieces || !Object.keys(pieces).length || (v.mode !== "encounter" && v.mode !== "tactical") || !v.encounter) {
      if (v?.mode !== "tactical") this.active = null;
      return;
    }
    // One look per encounter: its groups name it.
    const key = `${sid}|${v.encounter.groups.map((g) => g.id).join(",")}`;
    if (key === this.checked) return;
    this.checked = key;
    let enc: EncounterState | null = null;
    try {
      const rv = (await this.game.api.call("get_referee_view", { path: { session_id: sid }, role: "referee" })) as unknown as { encounter: EncounterState | null };
      enc = rv.encounter;
    } catch {
      return;
    }
    const sp = enc?.kind === "keyed" && enc.area_ref ? pieces[enc.area_ref] : undefined;
    if (!enc || !sp || setPieceProblems(sp).length) {
      this.active = null;
      return;
    }
    const piece = compileSetPiece(sp);
    const ref = enc.area_ref!;
    if (enc.supplied_field) {
      // A game opened mid-encounter: the field was sent before.
      const f = enc.supplied_field.battlefield;
      this.active = f.width === piece.battlefield.width && f.height === piece.battlefield.height ? { ref, piece } : null;
      return;
    }
    const out = await this.game.referee(setBattlefieldCommand(piece) as AnyCommand);
    this.active = out?.accepted ? { ref, piece } : null;
  }

  /** Lay out the ground for a meeting in the open, again whenever it moves or the two sides draw nearer. */
  private async inTheOpen(v: PlayerView, sid: string): Promise<void> {
    if (!v.encounter || (v.mode !== "encounter" && v.mode !== "battle" && v.mode !== "tactical")) {
      if (v.mode !== "tactical") this.active = null;
      if (v.mode === "traveling" && this.called?.group) this.called = null;
      this.checked = "";
      return;
    }
    const group = v.encounter.groups[0]?.id ?? "";
    // The field an event called for is this meeting's, and no other's.
    if (this.called && this.called.group === null) this.called.group = group;
    if (this.called && this.called.group !== group) this.called = null;
    const at = v.travel?.at ?? "";
    const seed = `${sid}|${at}|${group}`;
    const gap = gapOf(v);
    // On the grid the field stays as it is, however the distances change.
    const key = v.mode === "tactical" ? `${seed}|grid` : `${seed}|${gap}|${v.encounter.flight_days ?? ""}`;
    if (key === this.checked) return;
    if (v.mode === "tactical" && this.active?.ref === seed) {
      this.checked = key;
      return;
    }
    this.checked = key;
    let rv: { encounter: EncounterState | null; journey: { at: string; reckoned?: string | null } | null };
    try {
      rv = (await this.game.api.call("get_referee_view", { path: { session_id: sid }, role: "referee" })) as unknown as typeof rv;
    } catch {
      return;
    }
    const lost = !!rv.journey?.reckoned && rv.journey.reckoned !== rv.journey.at;
    const dress = this.sidecar()?.world;
    // At sea the engine still has the party in its last port, so only an event's own field comes before the deck.
    const deck = this.deck(seed);
    const own = this.called?.field ? dress?.battlefields?.[`event:${this.called.field}`] : undefined;
    const sp = deck ? (own && !setPieceProblems(own).length ? own : deck) : (drawnField(v, dress, lost, this.called?.field) ?? battleground(placeOf(v, dress), seed, gap));
    const piece = compileSetPiece(sp);
    const there = v.mode === "tactical" ? rv.encounter?.supplied_field?.battlefield : null;
    if (there) {
      // A game opened mid-battle: the field is the one made here, or one an event called for. Failing
      // both, what blocks the way is drawn as rock.
      const wanted = JSON.stringify(there.blocked ?? []);
      const drawn = Object.values(dress?.battlefields ?? {}).filter((f) => f.ground && !setPieceProblems(f).length);
      const found = [sp, ...drawn].map((f) => ({ f, piece: compileSetPiece(f) })).find((c) => JSON.stringify(c.piece.battlefield.blocked) === wanted);
      const rock = { ...piece, props: (there.blocked ?? []).map(([x, y]) => ({ square: [x, y] as [number, number], kind: "crag" })) };
      this.active = { ref: seed, piece: found?.piece ?? rock, ground: (found?.f ?? sp).ground };
      return;
    }
    const out = await this.game.referee(setBattlefieldCommand(piece) as AnyCommand, { quiet: true });
    // Refused once a round has been fought, as when the party was surprised: the ground is bare then.
    if (out?.accepted) this.active = { ref: seed, piece, ground: sp.ground };
    else if (this.active?.ref !== seed) this.active = null;
  }
}
