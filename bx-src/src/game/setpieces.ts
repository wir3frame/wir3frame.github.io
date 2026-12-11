// Set pieces in play (module/setpiece.ts): when a keyed encounter opens in an area the module gave a
// hand-made battlefield, send it to osrlib with `set_battlefield`, so the battle is fought there and
// not on the field osrlib builds from the map. Only the referee view says which area an encounter is
// keyed to, so it's read once per encounter, not on every change.
import type { AnyCommand } from "../engine/api";
import { type CompiledSetPiece, compileSetPiece, setBattlefieldCommand, setPieceProblems } from "../module/setpiece";
import type { Sidecar } from "../module/sidecar";
import type { Game } from "./store";

interface EncounterState {
  kind: string;
  area_ref: string | null;
  supplied_field: { battlefield: { width: number; height: number } } | null;
}

export class SetPieces {
  /** The set piece the current battle is fought on, to draw its props; null on a field from the map. */
  active: { ref: string; piece: CompiledSetPiece } | null = null;
  private checked = "";

  constructor(
    private game: Game,
    private sidecar: () => Sidecar | null,
  ) {}

  /** After every change: send the encounter's set piece once, and learn whether the battle is on one. True if that changed. */
  async update(): Promise<boolean> {
    const was = this.active;
    await this.check();
    return this.active !== was;
  }

  private async check(): Promise<void> {
    const v = this.game.view;
    const sid = this.game.session?.id;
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
}
