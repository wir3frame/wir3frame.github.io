// A scripted playthrough of bxapi's built-in Barrow, through the same API calls a player's UI makes:
// create a party, enter the barrow, fight the goblins in the guard room, take the Jade Idol from under
// the shrine's altar, walk out and travel home, which completes the quest and the adventure.
// The debug console runs it step by step; the tests run it end to end.
import type { AnyCommand, BattleDeclarationInput, BxApi, CommandOutcome, Inventory, PlayerView } from "../engine/api";

export const QUICK_PARTY = [
  { name: "Brenna", class_id: "fighter", alignment: "lawful", kit: ["leather", "sword"] },
  { name: "Tomas", class_id: "cleric", alignment: "lawful", kit: ["leather", "mace"] },
  { name: "Wren", class_id: "thief", alignment: "neutral", kit: ["leather", "dagger"] },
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
        equip_item_ids: [...m.kit],
      },
    });
    ids.push(c.id);
  }
  return ids;
}

/** One declaration per member who must declare: front-rank members in reach attack the first group. */
export function battleDeclarations(view: PlayerView): BattleDeclarationInput[] {
  const encounter = view.encounter;
  if (!encounter) return [];
  const rates = Object.fromEntries(view.party.map((m) => [m.id, m.encounter_rate_feet]));
  const target = encounter.groups.find((g) => !g.fled);
  return encounter.declarers.map((id): BattleDeclarationInput => {
    const distance = target ? (target.member_distance_feet[id] ?? target.distance_feet ?? 0) : 0;
    if (!target || !encounter.front_rank.includes(id) || distance > (rates[id] ?? 0) + 5) {
      return { character_id: id, action: "hold" };
    }
    return {
      character_id: id,
      action: "attack",
      target_group_id: target.id,
      ...(target.front_rank.includes(id) ? {} : { move: "close" as const }),
    };
  });
}

const SHRINE: [number, number] = [4, 0];
const CACHE = "idol_shrine";
const IDOL = "jade-idol";

/** The next command toward finishing the Barrow, or null when there is nothing left to do. */
export function nextBarrowCommand(view: PlayerView, mode: string): AnyCommand | null {
  if (mode === "victory" || mode === "game_over") return null;
  if (mode === "battle") return { command_type: "resolve_battle_round", declarations: battleDeclarations(view) };
  if (mode === "encounter") return { command_type: "engage_battle" };
  // osrlib types a member's pack as an open dict; its docs give it Inventory's keys.
  const hasIdol = view.party.some((m) =>
    (m.inventory as unknown as Inventory).items.some((i) => "template" in i && i.template.id === IDOL),
  );
  if (mode === "town") return hasIdol ? null : { command_type: "enter_dungeon", dungeon_id: "barrow" };
  // Exploring: the Barrow's first level is one row of five cells, entrance at x = 0.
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
    const command = nextBarrowCommand(view, mode);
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
