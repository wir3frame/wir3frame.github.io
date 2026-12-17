import { expect, it, vi } from "vitest";
import type { BxApi, PlayerView } from "../src/engine/api";
import { emptySidecar } from "../src/module/bxmod";
import { EventRuntime } from "../src/module/runtime";
import { validateSidecar, type Step, type BxEvent } from "../src/module/sidecar";

const action = (id: string, steps: Step[]): BxEvent => ({
  id, steps, repeatable: true, trigger: { on: "action", label: id, where: "town" },
});
const moduleWith = (...events: BxEvent[]) => ({ ...emptySidecar("Test town"), events });

const forbidden: Step[] = [{ do: "referee", command: { command_type: "use_stairs" } }];
const branches: [string, Step][] = [
  ["choice", { do: "ask", text: "Choose", choices: [{ label: "Continue", steps: forbidden }] }],
  ["answer", { do: "input", text: "Name", answers: [{ match: ["test"], steps: forbidden }], otherwise: [] }],
  ["fallback", { do: "input", text: "Name", answers: [], otherwise: forbidden }],
  ["ability", { do: "who_tries", text: "Try", ability: "str", success: [], failure: forbidden }],
  ["chance", { do: "random", chance_in_six: 1, success: forbidden }],
  ["condition", { do: "if", when: [], then: [], else: forbidden }],
];

it.each(branches)("checks the command allowlist inside a %s branch", (_, branch) => {
  const issues = validateSidecar(moduleWith(action("check", [branch])), null);
  expect(issues).toContainEqual(expect.objectContaining({
    level: "error", path: expect.stringContaining(".command"), message: expect.stringContaining('can\'t send "use_stairs"'),
  }));
});

it("accepts ordinary journal events and rejects unknown steps and excessive nesting", () => {
  const check = (steps: Step[]) => validateSidecar(moduleWith(action("check", steps)), null).filter(i => i.level === "error");
  let steps: Step[] = [{ do: "journal", text: "Found the key" }];
  expect(check(steps)).toEqual([]);
  expect(check([{ do: "unknown" } as unknown as Step])).toHaveLength(1);
  for (let i = 0; i < 32; i++) steps = [{ do: "if", when: [], then: steps }];
  expect(check(steps).some(i => i.message.includes("nested too deeply"))).toBe(true);
});

it("stops a looping chain at the shared step limit and releases the next action", async () => {
  const page = vi.fn(async () => 0);
  const say = vi.fn();
  const referee = vi.fn(async () => null);
  const runtime = new EventRuntime({
    api: { call: async () => ({ flags: {} }) } as unknown as BxApi,
    sessionId: () => "test", view: () => ({ mode: "town", party: [] } as unknown as PlayerView),
    say, referee,
  }, moduleWith(
    action("loop", [{ do: "text", text: "Repeat" }, { do: "chain", event: "loop" }, { do: "journal", text: "Unreachable" }]),
    action("next", [{ do: "text", text: "Done" }]),
  ), { page, input: vi.fn(), pickMember: vi.fn() });

  await runtime.runAction("loop");
  expect(page).toHaveBeenCalledTimes(250); // one page and one chain per iteration
  expect(say).toHaveBeenCalledWith(expect.stringContaining("ran too long"), "bad");
  expect(referee).not.toHaveBeenCalled();
  expect(runtime.busy).toBe(false);
  await runtime.runAction("next");
  expect(page).toHaveBeenLastCalledWith(expect.objectContaining({ text: "Done" }));
});
