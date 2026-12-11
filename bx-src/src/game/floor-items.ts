// Items on the battlefield, emulated (TACTICAL-PLAN.md T6, path B). osrlib has no items on a tactical
// battle's squares yet (mmacy/osrlib-python#770), so this is BX's own stand-in, off by default and
// labelled as an emulation where the player turns it on:
//   - Drop: the member's turn is spent (a `hold`), then the referee's `remove_item` takes the item
//     out of the pack, and BX notes it on the member's square.
//   - Pick up: from the member's square or one beside it, the turn is spent, then `grant_item` puts
//     it back in the pack.
//   - A thrown weapon (a dagger, hand axe or spear, at range) leaves the pack after the attack and
//     lands on the target's square.
//   - After a victory, whatever is still on the floor is gathered up and given back to the party.
//     After a retreat it's left behind, and lost.
// Its limits: the notes live beside the session, in this browser, not in the engine, so the engine's
// replay and the referee view don't know of them; only plain catalog items (not magic items, whose
// charges and enchantments a grant would lose) can be dropped; and a drop always costs the turn.
import type { AnyCommand, CommandOutcome, PlayerView } from "../engine/api";
import { type Carried, carriedBy } from "./sheet";
import type { Change, Game } from "./store";

const ON_KEY = "bx.game.flooritems";
const LEDGER_KEY = (sid: string) => `bx.game.floor.${sid}`;

/** Carry a game's floor items over to the session that replaces it (game/onto-the-grid.ts). */
export function moveFloorItems(from: string, to: string) {
  const items = localStorage.getItem(LEDGER_KEY(from));
  if (items === null) return;
  localStorage.setItem(LEDGER_KEY(to), items);
  localStorage.removeItem(LEDGER_KEY(from));
}

type Square = [number, number];
export interface FloorItem {
  square: Square;
  item_id: string;
  quantity: number;
  name: string;
}

export const floorItemsOn = () => localStorage.getItem(ON_KEY) === "on";
export function setFloorItemsOn(on: boolean) {
  if (on) localStorage.setItem(ON_KEY, "on");
  else localStorage.removeItem(ON_KEY);
}

const near = (a: readonly number[], b: readonly number[]) => Math.max(Math.abs(a[0]! - b[0]!), Math.abs(a[1]! - b[1]!)) <= 1;

/** What a member may drop: plain items, one at a time; not worn armour, which takes far longer than a round to take off. */
export function droppable(m: PlayerView["party"][number], v: PlayerView): Carried[] {
  return carriedBy(m, v).filter((c) => c.kind === "item" && c.ref && c.type !== "light" && c.where !== "armour");
}

export class FloorItems {
  items: FloorItem[] = [];
  private sid = "";

  constructor(private game: Game) {}

  /** The ledger of the open game, read back from this browser. */
  private ledger(): FloorItem[] {
    const sid = this.game.session?.id ?? "";
    if (sid !== this.sid) {
      this.sid = sid;
      try {
        this.items = sid ? (JSON.parse(localStorage.getItem(LEDGER_KEY(sid)) ?? "[]") as FloorItem[]) : [];
      } catch {
        this.items = [];
      }
    }
    return this.items;
  }

  private save() {
    if (!this.sid) return;
    if (this.items.length) localStorage.setItem(LEDGER_KEY(this.sid), JSON.stringify(this.items));
    else localStorage.removeItem(LEDGER_KEY(this.sid));
  }

  private add(square: Square, item_id: string, quantity: number, name: string) {
    const l = this.ledger();
    const same = l.find((i) => i.item_id === item_id && i.square[0] === square[0] && i.square[1] === square[1]);
    if (same) same.quantity += quantity;
    else l.push({ square: [square[0], square[1]], item_id, quantity, name });
    this.save();
  }

  /** Items on a member's square or the squares beside it. */
  within(square: readonly number[]): FloorItem[] {
    return this.ledger().filter((i) => near(i.square, square));
  }

  /** What to draw: a bundle per square, a heap from three items. */
  props(): { square: Square; kind: string; count: number }[] {
    const by = new Map<string, { square: Square; kind: string; count: number }>();
    for (const i of this.ledger()) {
      const k = i.square.join(",");
      const p = by.get(k) ?? { square: i.square, kind: "item", count: 0 };
      p.count += i.quantity;
      by.set(k, p);
    }
    return [...by.values()];
  }

  /** Drop one of a member's items on their square: the turn, then the item. */
  async drop(memberId: string, c: Carried): Promise<boolean> {
    const square = this.squareOf(memberId);
    if (!square) return false;
    const held = await this.game.send({ command_type: "take_tactical_action", action: { character_id: memberId, action: "hold" } } as AnyCommand);
    if (!held?.accepted) return false;
    const out = await this.game.referee({ command_type: "remove_item", source: "bx:floor-items", character_id: memberId, item_id: c.ref, quantity: 1 } as unknown as AnyCommand);
    if (!out?.accepted) return false;
    const one = c.quantity > 1 ? (this.game.view?.item_names[c.ref] ?? c.ref) : c.name;
    this.add(square, c.ref, 1, one);
    this.game.say(`${this.game.names.get(memberId) ?? memberId} drops the ${one}.`, "info");
    return true;
  }

  /** Pick an item up from the member's square or one beside it: the turn, then the item. */
  async pickUp(memberId: string, item: FloorItem): Promise<boolean> {
    const square = this.squareOf(memberId);
    if (!square || !near(item.square, square)) return false;
    const held = await this.game.send({ command_type: "take_tactical_action", action: { character_id: memberId, action: "hold" } } as AnyCommand);
    if (!held?.accepted) return false;
    const out = await this.game.referee({ command_type: "grant_item", source: "bx:floor-items", character_id: memberId, item_id: item.item_id, quantity: 1, spell_ids: [] } as unknown as AnyCommand);
    if (!out?.accepted) return false;
    this.take(item, 1);
    this.game.say(`${this.game.names.get(memberId) ?? memberId} picks up the ${item.name}.`, "info");
    return true;
  }

  private take(item: FloorItem, n: number) {
    const l = this.ledger();
    item.quantity -= n;
    if (item.quantity <= 0) l.splice(l.indexOf(item), 1);
    this.save();
  }

  private squareOf(id: string): Square | null {
    const s = this.game.view?.encounter?.tactical?.combatants.find((c) => c.id === id)?.square;
    return s ? [s[0], s[1]] : null;
  }

  /**
   * After every change while it's on: a thrown weapon leaves the pack and lands by its target, and a
   * battle won gathers up what's on the floor.
   */
  async afterChange(c: Change): Promise<void> {
    if (!floorItemsOn() || !c.cmd || !c.outcome?.accepted) return;
    this.ledger();
    const cmd = c.cmd as { command_type: string; action?: { action: string; character_id: string; targets?: string[]; weapon_id?: string | null; ammunition_id?: string | null } };
    const a = cmd.command_type === "take_tactical_action" ? cmd.action : undefined;
    if (a?.action === "attack" && a.weapon_id && !a.ammunition_id && c.viewBefore) await this.thrown(a.character_id, a.weapon_id, a.targets?.[0], c.viewBefore);
    const ended = (c.outcome as CommandOutcome).events.find((e) => e.event_type === "battle_ended") as { code?: string } | undefined;
    if (ended) await this.battleOver(ended.code ?? "");
  }

  private async thrown(memberId: string, weaponId: string, target: string | undefined, before: PlayerView) {
    const t = before.encounter?.tactical;
    const me = t?.combatants.find((x) => x.id === memberId);
    const foe = t?.combatants.find((x) => x.id === target) ?? t?.bodies.find((x) => x.id === target);
    if (!me || !foe || near(me.square, foe.square)) return;
    // Only a weapon that is thrown: one for melee and missiles both, with no ammunition.
    const m = before.party.find((x) => x.id === memberId);
    const raw = m && ((m.inventory as { wielded?: { template?: { id?: string; qualities?: string[] } }[]; items?: { template?: { id?: string; qualities?: string[] } }[] }) ?? {});
    const tpl = [...(raw?.wielded ?? []), ...(raw?.items ?? [])].map((i) => i.template).find((x) => x?.id === weaponId);
    if (!tpl?.qualities?.includes("melee") || !tpl.qualities.includes("missile")) return;
    const out = await this.game.referee({ command_type: "remove_item", source: "bx:floor-items", character_id: memberId, item_id: weaponId, quantity: 1 } as unknown as AnyCommand);
    if (!out?.accepted) return;
    this.add([foe.square[0], foe.square[1]], weaponId, 1, before.item_names[weaponId] ?? weaponId);
  }

  private async battleOver(code: string) {
    const l = this.ledger();
    if (!l.length) return;
    if (code === "battle.ended.victory") {
      const v = this.game.view;
      const who = v?.party.find((m) => m.current_hp > 0 && !m.conditions.includes("dead"));
      if (who) {
        const got: string[] = [];
        for (const i of l) {
          const out = await this.game.referee({
            command_type: "grant_item",
            source: "bx:floor-items",
            character_id: who.id,
            item_id: i.item_id,
            quantity: i.quantity,
            spell_ids: [],
          } as unknown as AnyCommand);
          if (out?.accepted) got.push(i.quantity > 1 ? `${i.quantity} ${v?.item_names_plural[i.item_id] ?? i.name}` : `the ${i.name}`);
        }
        if (got.length) this.game.say(`Gathered after the fight, ${who.name} takes ${got.join(", ")}.`, "info");
      }
    } else if (code === "battle.ended.fled") this.game.say(`Left behind on the battlefield: ${l.map((i) => `the ${i.name}`).join(", ")}.`, "info");
    this.items = [];
    this.save();
  }
}
