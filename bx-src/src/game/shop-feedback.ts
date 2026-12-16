import type { MemberView } from "../engine/api";
import { h } from "./dom";
import { gpWorth, purseOf, purseText } from "./sheet";
import type { Game } from "./store";

type Purchase = "bought" | "equipped" | "packed" | false;

/** A purchase can redraw the whole shop several times as coins and items
 * change hands. Keep one live status line across all those redraws. */
export class ShopFeedback {
  private pending = false;
  private buyer = "";
  private line?: HTMLElement;

  private newLine() {
    return h("p", { class: "shop-status", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  }

  reset() {
    this.buyer = "";
    this.line = undefined;
  }

  status(member: MemberView) {
    if (!this.line || member.id !== this.buyer) {
      this.line = this.newLine();
      this.buyer = member.id;
      this.line.textContent = `${member.name} has ${purseText(purseOf(member))}. Select a portrait to change buyers.`;
    }
    return this.line;
  }

  async buy(game: Game, member: MemberView, item: string, purchase: () => Promise<Purchase>) {
    if (this.pending) return;
    this.pending = true;
    const line = this.status(member);
    const before = gpWorth(purseOf(member));
    line.className = "shop-status";
    line.textContent = `Buying ${item} for ${member.name}…`;
    try {
      const result = await purchase();
      const buyer = game.view?.party.find((m) => m.id === member.id);
      if (!buyer) return;
      const balance = gpWorth(purseOf(buyer));
      const spent = Math.round((before - balance) * 100) / 100;
      const remaining = `${Number(balance.toFixed(2))} gp left.`;
      if (!result) {
        line.className = "shop-status bad";
        line.textContent = `${member.name} couldn't buy ${item}. ${spent === 0 ? "No gold spent." : remaining}`;
        return;
      }
      line.className = "shop-status purchased";
      const action = result === "equipped" ? "bought and equipped" : "bought";
      const packed = result === "packed" ? " Couldn't equip it. Item kept in pack." : "";
      line.textContent = `${member.name} ${action} ${item} for ${spent} gp. ${remaining}${packed}`;
    } catch {
      line.className = "shop-status bad";
      line.textContent = `Couldn't confirm the purchase of ${item}. Check ${member.name}’s pack and purse.`;
    } finally {
      this.pending = false;
    }
  }
}
