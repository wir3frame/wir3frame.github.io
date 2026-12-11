// A scripted playthrough of bxapi's built-in Barrow, through the same API calls a player's UI makes:
// create a party, enter the barrow, fight the goblins in the guard room on the grid (with BX's own Quick
// commands), take the Jade Idol from under the shrine's altar, walk out and travel home, which completes
// the quest and the adventure. The debug console runs it step by step; the tests run it end to end.
import type { AnyCommand, BxApi, CommandOutcome, Inventory, PlayerView } from "../engine/api";
import { quickPartyCommand, rulesetFor } from "../game/tactical";

/** The ruleset a Barrow run starts with: battles on the grid, as BX fights them. */
export const BARROW_RULES = rulesetFor(null);

/** Six, as BX's sample party: a fight on the grid wants the numbers. All human, as scores are rolled and the demi-humans have minimums;
 * each kit costs 30 gp or less, the least a character starts with. */
export const QUICK_PARTY = [
  { name: "Brenna", class_id: "fighter", alignment: "lawful", kit: ["leather", "sword"] },
  { name: "Garrick", class_id: "fighter", alignment: "neutral", kit: ["leather", "sword"] },
  { name: "Tomas", class_id: "cleric", alignment: "lawful", kit: ["leather", "mace"] },
  { name: "Osric", class_id: "cleric", alignment: "lawful", kit: ["leather", "mace"] },
  // Wren carries the light: on the grid the party fights only what it can see.
  { name: "Wren", class_id: "thief", alignment: "neutral", kit: ["leather", "dagger", "torch", "tinder_box"] },
  { name: "Hale", class_id: "fighter", alignment: "lawful", kit: ["leather", "spear"] },
] as const;

/** Create the quick party as stored characters and return their ids in marching order. */
export async function createQuickParty(api: BxApi): Promise<string[]> {
  const ids: string[] = [];
  for (const m of QUICK_PARTY) {
    const c = await api.call("create_character", {
      body: {
        name: m.name,
        class_id: m.class_id,
        alignment: m.alignment,
        purchases: m.kit.map((item_id) => ({ item_id })),
        equip_item_ids: m.kit.filter((i) => i !== "torch" && i !== "tinder_box"),
      },
    });
    ids.push(c.id);
  }
  return ids;
}

const SHRINE: [number, number] = [4, 0];
const CACHE = "idol_shrine";
const IDOL = "jade-idol";

/** Whether the Barrow still has a command to give: false once it's won, lost, or home with the idol. */
export function barrowLeft(view: PlayerView, mode: string): boolean {
  if (mode === "victory" || mode === "game_over") return false;
  return !(mode === "town" && carriesIdol(view));
}

// osrlib types a member's pack as an open dict; its docs give it Inventory's keys.
const carries = (m: PlayerView["party"][number], id: string) => (m.inventory as unknown as Inventory).items.some((i) => "template" in i && i.template.id === id);
const carriesIdol = (view: PlayerView) => view.party.some((m) => carries(m, IDOL));

/** The next command toward finishing the Barrow, or null when there is nothing left to do. A battle is fought on the grid with Quick. */
export async function nextBarrowCommand(api: BxApi, sessionId: string, view: PlayerView, mode: string): Promise<AnyCommand | null> {
  if (!barrowLeft(view, mode)) return null;
  if (mode === "tactical") return quickPartyCommand(api, sessionId, view);
  if (mode === "encounter") return { command_type: "engage_battle" };
  const hasIdol = carriesIdol(view);
  if (mode === "town") return { command_type: "enter_dungeon", dungeon_id: "barrow" };
  // Exploring: first a light, then the Barrow's first level is one row of five cells, entrance at x = 0.
  const bearer = view.party.find((m) => m.current_hp > 0 && carries(m, "torch") && carries(m, "tinder_box"));
  if (bearer && !view.effects.some((e) => e.kind === "light")) return { command_type: "light_source", character_id: bearer.id, item_id: "torch", until_lit: true } as AnyCommand;
  const loc = view.location;
  const [x] = loc.position ?? [0, 0];
  if (!hasIdol) {
    if (x < SHRINE[0]) return { command_type: "move_party", direction: "east" };
    return { command_type: "take_treasure", feature_id: CACHE };
  }
  if (x > 0) return { command_type: "move_party", direction: "west" };
  return { command_type: "travel_to_town" };
}

export interface ScriptStep {
  command: AnyCommand;
  outcome: CommandOutcome;
}

/** Play from the session's current state to the end. Returns every step; stops after `limit` commands. */
export async function playBarrow(api: BxApi, sessionId: string, limit = 200, onStep?: (s: ScriptStep) => void) {
  const steps: ScriptStep[] = [];
  let view = await api.call("get_player_view", { path: { session_id: sessionId } });
  let mode: string = view.mode;
  for (let i = 0; i < limit; i++) {
    const command = await nextBarrowCommand(api, sessionId, view, mode);
    if (!command) break;
    const outcome = await api.call("send_command", { path: { session_id: sessionId }, query: { include: "view" }, body: command });
    const step = { command, outcome };
    steps.push(step);
    onStep?.(step);
    if (!outcome.accepted) throw new Error(`${command.command_type} refused: ${outcome.rejections.map((r) => r.code).join(", ")}`);
    view = outcome.view!;
    mode = outcome.mode;
  }
  return { steps, mode, view };
}
