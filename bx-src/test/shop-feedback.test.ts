import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MemberView } from "../src/engine/api";
import type { Game } from "../src/game/store";
import { ShopFeedback } from "../src/game/shop-feedback";

beforeEach(() => {
  vi.stubGlobal("document", { createElement: () => ({ setAttribute() {} }) });
});
afterEach(() => vi.unstubAllGlobals());

const buyer = (gp: number, name = "Bram") => ({ id: name, name, inventory: { purse: { gp, sp: 2, cp: 3 } } }) as unknown as MemberView;

it.each(["bought", "equipped", "packed"] as const)("keeps a %s receipt through redraws and clears it for another buyer", async (result) => {
  const counter = new ShopFeedback();
  const member = buyer(25);
  const game = { view: { party: [member] } } as unknown as Game;
  const line = counter.status(member);
  await counter.buy(game, member, "Shield", async () => {
    game.view!.party[0] = buyer(15);
    expect(counter.status(game.view!.party[0]!)).toBe(line);
    return result;
  });
  expect(line.textContent).toContain("Shield for 10 gp. 15.23 gp left.");
  expect(line.textContent).toContain(result === "equipped" ? "Bram bought and equipped" : "Bram bought Shield");
  expect(line.textContent?.includes("kept in pack")).toBe(result === "packed");
  expect(counter.status(buyer(20, "Imra")).textContent).not.toContain("Shield");
});

it("does not report a refunded scroll as a purchase or charge twice while waiting", async () => {
  const member = buyer(30);
  const game = { view: { party: [member] } } as unknown as Game;
  const counter = new ShopFeedback();
  const again = vi.fn();
  await counter.buy(game, member, "a scroll of Web", async () => {
    await counter.buy(game, member, "a scroll of Web", again);
    return false;
  });
  expect(again).not.toHaveBeenCalled();
  expect(counter.status(member).textContent).toContain("couldn't buy a scroll of Web. No gold spent.");
});
