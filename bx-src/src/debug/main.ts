// BX debug console: everything bxapi offers, driven by hand. Start sessions from stored characters,
// see the legal commands and send them through forms built from their JSON Schemas, inspect the player
// and referee views and the event log, and save, restore, export and import games.
import {
  type AnyCommand,
  ApiError,
  BxApi,
  type CommandOutcome,
  type PlayerView,
  type Role,
  type SessionCommands,
  type SessionInfo,
  parseJson,
  stringifyJson,
} from "../engine/api";
import { EngineInUseError, LocalTransport } from "../engine/local-engine";
import { showBootProgress } from "../engine/boot-bar";
import { createQuickParty, nextBarrowCommand } from "./barrow-script";
import { jsonTree } from "./json-view";
import { type Schema, type Suggestion, buildForm, h } from "./schema-form";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// The engine files sit beside the game at /bx/engine/, one folder up from this page.
const transport = new LocalTransport(new URL("../engine/", document.baseURI).href);
const api = new BxApi(transport, (localStorage.getItem("bx.role") as Role | null) ?? "player");
$<HTMLSelectElement>("role").value = api.role;

const STARTER_KIT: Record<string, string[]> = {
  fighter: ["leather", "sword"],
  cleric: ["leather", "mace"],
  thief: ["leather", "dagger"],
  "magic-user": ["dagger"],
  dwarf: ["leather", "sword"],
  elf: ["leather", "sword"],
  halfling: ["leather", "sword"],
};

let session: SessionInfo | null = null;
let view: PlayerView | null = null;
let legal: SessionCommands | null = null;
let lastOutcome: CommandOutcome | null = null;
let tab = "view";
/** The ticked characters, in the order they were ticked: the party's marching order. */
let partyOrder: string[] = [];
const schemas = new Map<string, Schema>();

// Log ------------------------------------------------------------------------------------------

function log(text: string, cls = "") {
  const el = $("log");
  const stick = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
  el.append(h("div", { className: cls, textContent: text }));
  if (stick) el.scrollTop = el.scrollHeight;
}

function logError(e: unknown) {
  if (e instanceof ApiError) {
    log(`✗ ${e.operation}: ${e.problem.code}: ${e.problem.detail}`, "bad");
    for (const fe of e.problem.errors ?? []) log(`    ${fe.loc.join(".")}: ${fe.msg}`, "bad");
  } else log(`✗ ${e instanceof Error ? e.message : String(e)}`, "bad");
}

/** Run an action with its button disabled, logging any error. */
async function act(btn: HTMLButtonElement | null, fn: () => Promise<void>) {
  if (btn) btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    logError(e);
  } finally {
    if (btn) btn.disabled = false;
  }
}

// Lists ----------------------------------------------------------------------------------------

async function refreshLists() {
  const [adventures, characters, sessions] = await Promise.all([
    api.call("list_adventures", { query: { limit: 100 } }),
    api.call("list_characters", { query: { limit: 100 } }),
    api.call("list_sessions", { query: { limit: 100 } }),
  ]);
  const adv = $<HTMLSelectElement>("adventure");
  const chosen = adv.value;
  adv.replaceChildren(...adventures.items.map((a) => h("option", { value: a.id ?? "", textContent: a.name })));
  if (chosen) adv.value = chosen;

  const chars = $("characters");
  partyOrder = partyOrder.filter((id) => characters.items.some((c) => c.id === id));
  chars.replaceChildren(
    ...characters.items.map((c) =>
      h(
        "div",
        { className: "item" },
        h("span", { className: "order", textContent: partyOrder.includes(c.id) ? String(partyOrder.indexOf(c.id) + 1) : "" }),
        h(
          "label",
          { className: "check" },
          h("input", {
            type: "checkbox",
            value: c.id,
            checked: partyOrder.includes(c.id),
            onchange: (e: Event) => {
              const on = (e.target as HTMLInputElement).checked;
              partyOrder = on ? [...partyOrder, c.id] : partyOrder.filter((id) => id !== c.id);
              void act(null, refreshLists);
            },
          }),
          ` ${c.name}`,
        ),
        h("span", { className: "dim", textContent: ` ${c.class_id} ${c.level}, ${c.max_hp} hp` }),
        button("×", "Delete this stored character", async () => {
          await api.call("delete_character", { path: { character_id: c.id } });
          await refreshLists();
        }),
      ),
    ),
  );
  if (!characters.items.length) chars.append(h("p", { className: "dim", textContent: "No stored characters yet." }));

  $("sessions").replaceChildren(
    ...sessions.items.map((s) =>
      h(
        "div",
        { className: "item" + (s.id === session?.id ? " on" : ""), dataset: { id: s.id } },
        h("a", { href: "#", textContent: s.name, onclick: (e: Event) => (e.preventDefault(), void act(null, () => openSession(s.id))) }),
        h("span", { className: "dim", textContent: ` ${s.mode}, rev ${s.revision}` }),
        button("×", "Delete this session", async () => {
          await api.call("delete_session", { path: { session_id: s.id } });
          if (s.id === session?.id) closeSession();
          await refreshLists();
        }),
      ),
    ),
  );
  if (!sessions.items.length) $("sessions").append(h("p", { className: "dim", textContent: "No sessions." }));
  await refreshSaves();
}

async function refreshSaves() {
  const saves = await api.call("list_saves", { query: { limit: 100 } });
  $("saves").replaceChildren(
    ...saves.items.map((s) =>
      h(
        "div",
        { className: "item" },
        h("span", { textContent: s.label ?? "(no label)" }),
        h("span", { className: "dim", textContent: ` ${s.adventure_name}, ${s.mode}, ${s.created_at.replace("T", " ").replace("Z", "")}` }),
        button("Restore", "Restore into a new session", async () => {
          const restored = await api.call("restore_save", { path: { save_id: s.id }, body: {} });
          log(`✓ restored "${s.label ?? s.id}" as ${restored.name}`, "ok");
          await openSession(restored.id);
        }),
        // bxapi lets only the referee read or import save documents: they hold hidden state (the dice
        // seeds, unrevealed map) a player could use to cheat.
        button("Export", "Download the save document (referee)", async () => {
          const doc = await api.call("get_save_document", { path: { save_id: s.id } });
          download(`bx-save-${(s.label ?? s.id).replace(/\W+/g, "-")}.json`, stringifyJson(doc, 2));
        }),
        button("×", "Delete this save", async () => {
          await api.call("delete_save", { path: { save_id: s.id } });
          await refreshSaves();
        }),
      ),
    ),
  );
  if (!saves.items.length) $("saves").append(h("p", { className: "dim", textContent: "No saves." }));
}

function button(text: string, title: string, fn: () => Promise<void>) {
  const b = h("button", { type: "button", className: "small" + (title.endsWith("(referee)") ? " referee-only" : ""), textContent: text, title });
  b.onclick = () => void act(b, fn);
  return b;
}

function download(name: string, text: string) {
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Session --------------------------------------------------------------------------------------

async function openSession(id: string) {
  session = await api.call("get_session", { path: { session_id: id } });
  localStorage.setItem("bx.session", id);
  log(`— ${session.name} (${session.adventure_name})`, "dim");
  await refreshState();
  await refreshLists();
}

function closeSession() {
  session = view = legal = null;
  localStorage.removeItem("bx.session");
  render();
}

async function refreshState() {
  if (!session) return render();
  const sid = { session_id: session.id };
  [view, legal, session] = await Promise.all([
    api.call("get_player_view", { path: sid }),
    api.call("list_session_commands", { path: sid }),
    api.call("get_session", { path: sid }),
  ]);
  render();
}

async function send(command: AnyCommand) {
  if (!session) return;
  const outcome = await api.call("send_command", {
    path: { session_id: session.id },
    query: { include: "view" },
    body: command,
  });
  lastOutcome = outcome;
  const label = command.command_type + ("direction" in command ? ` ${command.direction}` : "");
  log(`${outcome.accepted ? "›" : "✗"} ${label}  [${outcome.mode}, rev ${outcome.revision}]`, outcome.accepted ? "cmd" : "bad");
  for (const r of outcome.rejections) log(`    refused: ${r.code} ${Object.keys(r.params ?? {}).length ? JSON.stringify(r.params) : ""}`, "bad");
  for (const m of outcome.messages) log("    " + m, "msg");
  if (outcome.ended) log(`    The adventure is over (${outcome.mode}).`, "ok");
  view = outcome.view ?? view;
  const sid = { session_id: session.id };
  [legal, session] = await Promise.all([api.call("list_session_commands", { path: sid }), api.call("get_session", { path: sid })]);
  render();
  const row = document.querySelector(`#sessions [data-id="${session.id}"] .dim`);
  if (row) row.textContent = ` ${session.mode}, rev ${session.revision}`;
}

// Rendering ------------------------------------------------------------------------------------

function render() {
  document.body.classList.toggle("is-referee", api.role === "referee");
  const cur = $("current");
  if (session && view) {
    const loc = view.location;
    const where = loc.kind === "town" ? `in ${view.town_name}` : `${loc.dungeon_id} L${loc.level_number} at (${loc.position?.join(", ")}) facing ${loc.facing}`;
    cur.replaceChildren(
      h("div", { className: "title", textContent: session.name }),
      h("div", { className: "dim", textContent: `${session.adventure_name} · ${session.mode} · rev ${session.revision} · ${where}` }),
      h(
        "table",
        { className: "party" },
        ...view.party.map((m) =>
          h(
            "tr",
            {},
            h("td", { textContent: m.name }),
            h("td", { className: "dim", textContent: `${m.class_name} ${m.level}` }),
            h("td", { className: m.current_hp <= 0 ? "bad" : "", textContent: `${m.current_hp}/${m.max_hp} hp` }),
            h("td", { className: "dim", textContent: m.conditions.join(", ") }),
          ),
        ),
      ),
    );
  } else cur.replaceChildren(h("p", { className: "dim", textContent: "No session open." }));

  $("mode").textContent = legal?.mode ?? "";
  const chips = $("legal");
  chips.replaceChildren();
  if (legal) {
    for (const kind of ["play", "referee"] as const) {
      const list = legal.commands.filter((c) => c.kind === kind);
      if (!list.length) continue;
      chips.append(h("div", { className: "sub", textContent: kind === "play" ? "Player commands" : "Referee commands" }));
      for (const c of list) {
        const b = h("button", { type: "button", className: `chip ${kind}`, textContent: c.command_type });
        b.onclick = () => void act(null, () => pickCommand(c.command_type));
        chips.append(b);
      }
    }
  }
  // A restored session has no adventure_id (the save carries its own copy), so look for the barrow itself.
  const barrow = !!view?.dungeons.some((d) => d.id === "barrow");
  const canScript = barrow && !!view && !!nextBarrowCommand(view, legal?.mode ?? "");
  $<HTMLButtonElement>("script-step").disabled = $<HTMLButtonElement>("script-run").disabled = !canScript;
  void renderInspect();
}

async function pickCommand(type: string) {
  let schema = schemas.get(type);
  if (!schema) {
    const detail = await api.call("get_command", { path: { command_type: type } });
    schema = detail.json_schema as Schema;
    schemas.set(type, schema);
  }
  const form = buildForm(schema, suggest);
  const raw = h("textarea", { className: "raw", rows: 8, spellcheck: false });
  const useRaw = h("input", { type: "checkbox" });
  const showRaw = (on: boolean) => {
    useRaw.checked = on;
    raw.hidden = !on;
    form.el.hidden = on;
  };
  useRaw.onchange = () => {
    if (useRaw.checked) raw.value = stringifyJson({ command_type: type, ...(form.get() as object) }, 2);
    showRaw(useRaw.checked);
  };
  raw.hidden = true;
  const sendBtn = h("button", { type: "button", className: "primary", textContent: "Send" });
  const body = () => (useRaw.checked ? (parseJson(raw.value) as AnyCommand) : ({ command_type: type, ...(form.get() as object) } as AnyCommand));
  sendBtn.onclick = () => void act(sendBtn, () => send(body()));
  const extras: HTMLElement[] = [];
  if (type === "resolve_battle_round") {
    const fill = h("button", { type: "button", textContent: "Fill: front rank attacks" });
    fill.onclick = () => {
      if (!view) return;
      showRaw(true);
      raw.value = stringifyJson(nextBarrowCommand(view, "battle"), 2);
    };
    const preview = h("button", { type: "button", textContent: "Preview round" });
    preview.onclick = () =>
      void act(preview, async () => {
        const cmd = body() as { declarations?: unknown[] };
        const p = await api.call("preview_battle_round", {
          path: { session_id: session!.id },
          body: { declarations: (cmd.declarations ?? []) as never },
        });
        tab = "preview";
        showJson(p, "Battle round preview");
        for (const b of document.querySelectorAll<HTMLButtonElement>(".tabs button")) b.setAttribute("aria-selected", "false");
      });
    extras.push(fill, preview);
  }
  const summary = (schema.description ?? "").split("\n\n")[0] ?? "";
  $("command").replaceChildren(
    h("div", { className: "title", textContent: type }),
    h("p", { className: "dim", textContent: summary }),
    form.el,
    raw,
    h("div", { className: "bar" }, sendBtn, ...extras, h("label", { className: "check" }, useRaw, " Edit as JSON")),
  );
}

/** Values to suggest for a command field, from the current view. */
function suggest(field: string): Suggestion[] {
  if (!view) return [];
  const party = view.party.map((m) => ({ value: m.id, label: `${m.name} (${m.class_name})` }));
  const groups = (view.encounter?.groups ?? []).map((g) => ({ value: g.id, label: `${g.count} ${g.count === 1 ? g.label : g.label_plural}` }));
  const names = (map: Record<string, string | undefined>) => Object.entries(map).map(([value, label]) => ({ value, label }));
  if (/^(character_id|recipient_id|replacement_id|from_character_id|to_character_id|speaker_id|sleeper_id|member_id)$/.test(field)) return party;
  if (field === "target_group_id") return groups;
  if (field === "target") return [...party, ...groups];
  if (field === "feature_id") return [...view.features_here.map((f) => ({ value: f })), { value: "pile", label: "goods dropped here" }];
  if (field === "dungeon_id") return view.dungeons.map((d) => ({ value: d.id, label: d.name }));
  if (/^(item_id|weapon_id|ammunition_id)$/.test(field)) return names(view.item_names);
  if (field === "spell_id") return names(view.spell_names);
  if (field === "direction" || field === "facing" || field === "side") return ["north", "east", "south", "west"].map((value) => ({ value }));
  return [];
}

async function renderInspect() {
  if (tab === "preview") return;
  for (const b of document.querySelectorAll<HTMLButtonElement>(".tabs button")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  const box = $("inspect");
  if (!session) return box.replaceChildren(h("p", { className: "dim", textContent: "Open a session to inspect it." }));
  try {
    if (tab === "view") showJson(view, "Player view");
    else if (tab === "outcome") showJson(lastOutcome, "Last command outcome");
    else if (tab === "referee") {
      if (api.role !== "referee") return box.replaceChildren(h("p", { className: "dim", textContent: "The referee view needs the referee role." }));
      showJson(await api.call("get_referee_view", { path: { session_id: session.id } }), "Referee view");
    } else if (tab === "events") {
      const page = await api.call("list_events", {
        path: { session_id: session.id },
        query: { limit: 200, visibility: api.role === "referee" ? "referee" : "player" },
      });
      showJson(page, "Event log (first 200)", 2);
    }
  } catch (e) {
    logError(e);
  }
}

function showJson(value: unknown, title: string, depth = 1) {
  $("inspect").replaceChildren(h("div", { className: "sub", textContent: title }), jsonTree(value, depth));
}

// Wiring ---------------------------------------------------------------------------------------

for (const b of document.querySelectorAll<HTMLButtonElement>(".tabs button")) {
  b.onclick = () => {
    tab = b.dataset.tab!;
    void renderInspect();
  };
}

$<HTMLSelectElement>("role").onchange = (e) => {
  api.role = (e.target as HTMLSelectElement).value as Role;
  localStorage.setItem("bx.role", api.role);
  void act(null, refreshState);
};

$("clear-log").onclick = () => $("log").replaceChildren();

$("quick-party").onclick = (e) =>
  void act(e.target as HTMLButtonElement, async () => {
    partyOrder = await createQuickParty(api);
    log("✓ created Brenna, Tomas and Wren", "ok");
    await refreshLists();
  });

$("char-create").onclick = (e) =>
  void act(e.target as HTMLButtonElement, async () => {
    const class_id = $<HTMLSelectElement>("char-class").value;
    const kit = $<HTMLInputElement>("char-kit").checked ? (STARTER_KIT[class_id] ?? []) : [];
    const c = await api.call("create_character", {
      body: {
        name: $<HTMLInputElement>("char-name").value,
        class_id,
        alignment: $<HTMLSelectElement>("char-align").value as "lawful",
        purchases: kit.map((item_id) => ({ item_id })),
        equip_item_ids: kit,
      },
    });
    log(`✓ created ${c.name}, a level ${c.level} ${c.class_id} with ${c.character.max_hp} hp`, "ok");
    await refreshLists();
  });

$("start").onclick = (e) =>
  void act(e.target as HTMLButtonElement, async () => {
    const character_ids = partyOrder;
    const seed = $<HTMLInputElement>("seed").value;
    const s = await api.call("create_session", {
      body: {
        adventure_id: $<HTMLSelectElement>("adventure").value,
        character_ids,
        ...(seed && api.role === "referee" ? { seed: Number(seed) } : {}),
      },
    });
    log(`✓ started ${s.name}`, "ok");
    await openSession(s.id);
  });

$("save").onclick = (e) =>
  void act(e.target as HTMLButtonElement, async () => {
    if (!session) throw new Error("Open a session first.");
    const label = $<HTMLInputElement>("save-label").value || null;
    const s = await api.call("save_session", { path: { session_id: session.id }, body: { label } });
    log(`✓ saved "${s.label ?? s.id}"`, "ok");
    await refreshSaves();
  });

$<HTMLInputElement>("import").onchange = (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  void act(null, async () => {
    const doc = parseJson(await file.text());
    const s = await api.call("import_save", { body: doc as never });
    log(`✓ imported "${s.label ?? s.id}"`, "ok");
    input.value = "";
    await refreshSaves();
  });
};

$("script-step").onclick = (e) =>
  void act(e.target as HTMLButtonElement, async () => {
    const cmd = view && nextBarrowCommand(view, legal?.mode ?? "");
    if (cmd) await send(cmd);
  });

$("script-run").onclick = (e) =>
  void act(e.target as HTMLButtonElement, async () => {
    for (let i = 0; i < 200; i++) {
      const cmd = view && nextBarrowCommand(view, legal?.mode ?? "");
      if (!cmd) break;
      await send(cmd);
      if (!refused()) continue;
      break;
    }
  });

/** Whether the last command sent was refused (read through a function: send() reassigns it). */
const refused = () => lastOutcome?.accepted === false;

// Boot -----------------------------------------------------------------------------------------

const debugHooks = {
  api,
  transport,
  send,
  openSession,
  ready: false,
  get session() {
    return session;
  },
  get view() {
    return view;
  },
};
(window as unknown as { bx: typeof debugHooks }).bx = debugHooks;

render();
void (async () => {
  const bar = showBootProgress(transport, $("engine"));
  try {
    const info = await transport.boot();
    bar.done();
    $("engine").textContent = `bxapi ${info.bxapi} · osrlib ${info.osrlib} · Python ${info.python} · ready in ${((info.timings.total ?? 0) / 1000).toFixed(1)} s`;
    $("engine").className = "ok";
    const classes = await api.call("list_classes", { query: { limit: 100 } });
    $("char-class").replaceChildren(...classes.items.map((c) => h("option", { value: c.id, textContent: c.name })));
    await refreshLists();
    const last = localStorage.getItem("bx.session");
    if (last) await openSession(last).catch(() => localStorage.removeItem("bx.session"));
    debugHooks.ready = true;
  } catch (e) {
    bar.done();
    $("engine").textContent = e instanceof EngineInUseError ? e.message : `The engine failed to start: ${e instanceof Error ? e.message : String(e)}`;
    $("engine").className = "bad";
  }
})();
