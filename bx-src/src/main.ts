// Engine check page: boots the LocalEngine and plays the opening of the Barrow.
// Phase 1 replaces this with the debug console; Phase 2 with the game screen.
import { LocalEngine } from "./engine/local-engine";
import type { Command, CommandOutcome, ResolveBattleRound } from "./engine/types";

const logEl = document.getElementById("log")!;
const runBtn = document.getElementById("run") as HTMLButtonElement;
const sendBtn = document.getElementById("send") as HTMLButtonElement;
const cmdInput = document.getElementById("cmd") as HTMLInputElement;

function log(text: string, cls = "") {
  const d = document.createElement("div");
  d.className = cls;
  d.textContent = text;
  logEl.appendChild(d);
}

function showOutcome(label: string, o: CommandOutcome, ms: number) {
  log(`${o.accepted ? "✓" : "✗"} ${label}  [${ms.toFixed(0)} ms, mode=${o.mode}, rev=${o.revision}]`, o.accepted ? "ok" : "bad");
  for (const m of o.messages) log("    " + m, "msg");
  for (const r of o.rejections) log("    refused: " + r.code, "bad");
}

const engine = new LocalEngine();
// Exposed for debugging and automated checks.
(window as unknown as { bx: unknown }).bx = { engine, done: false };

async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t = performance.now();
  const r = await fn();
  return [r, performance.now() - t];
}

async function send(label: string, command: Command) {
  try {
    const [o, ms] = await timed(() => engine.sendCommand(command));
    showOutcome(label, o, ms);
  } catch (e) {
    log(`✗ ${label}: ${(e as Error).message}`, "bad");
  }
}

async function runScript() {
  runBtn.disabled = true;
  const doc = await (await fetch("adventures/barrow.json")).text();
  const [s, ms] = await timed(() => engine.newSession(doc, 7));
  log(`✓ new session, seed 7  [${ms.toFixed(0)} ms]`, "ok");
  log("    party: " + (s.view.party ?? []).map((m) => `${m.name} (${m.class_id}) hp ${m.current_hp}`).join(", "), "dim");

  const front = ["character-0001", "character-0002"].map((id) => ({
    character_id: id, action: "attack" as const, target_group_id: "group-0001", move: "close" as const,
  }));
  const round: ResolveBattleRound = {
    command_type: "resolve_battle_round",
    declarations: [...front, { character_id: "character-0003", action: "hold" }],
  };
  await send("enter_dungeon", { command_type: "enter_dungeon", dungeon_id: "barrow" });
  await send("move east", { command_type: "move_party", direction: "east" });
  await send("move east", { command_type: "move_party", direction: "east" });
  await send("engage_battle", { command_type: "engage_battle" });
  await send("battle round", round);

  const [saved, sms] = await timed(() => engine.save());
  log(`✓ save (${(saved.length / 1024).toFixed(0)} KB)  [${sms.toFixed(0)} ms]`, "ok");
  const [, lms] = await timed(() => engine.load(saved));
  log(`✓ load  [${lms.toFixed(0)} ms]`, "ok");
  await send("battle round", round);
  sendBtn.disabled = false;
  (window as unknown as { bx: { done: boolean } }).bx.done = true;
}

runBtn.onclick = () => void runScript().catch((e: Error) => log("✗ " + e.message, "bad"));
sendBtn.onclick = () => {
  try {
    void send("command", JSON.parse(cmdInput.value) as Command);
  } catch (e) {
    log("✗ " + (e as Error).message, "bad");
  }
};

log("Starting the rules engine…", "dim");
engine
  .boot()
  .then((info) => {
    const t = info.timings;
    log(`✓ Python ${info.python} · Pyodide ${info.pyodide} · osrlib ${info.osrlib} · pydantic ${info.pydantic}`, "ok");
    log(`    ready in ${((t.total ?? 0) / 1000).toFixed(1)} s`, "dim");
    runBtn.disabled = false;
  })
  .catch((e: Error) => log("✗ engine failed to start: " + e.message, "bad"));
