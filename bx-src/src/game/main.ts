// BX: boot the rules engine, then the title screen (continue, load, or start an adventure) and the
// UA-style play screen.
import { ApiError, BxApi, type SessionInfo } from "../engine/api";
import { EngineInUseError, LocalTransport } from "../engine/local-engine";
import { $, h } from "./dom";
import { PlayScreen } from "./play";
import { createSampleParty, installBundledAdventures } from "./setup";
import { Game } from "./store";

const transport = new LocalTransport();
const player = new BxApi(transport, "player");
const referee = new BxApi(transport, "referee");
const game = new Game(player);
const play = new PlayScreen(game, () => void showTitle());

/** The ticked characters, in marching order. */
let partyOrder: string[] = JSON.parse(localStorage.getItem("bx.game.party") ?? "[]") as string[];

function problem(e: unknown) {
  return e instanceof ApiError ? (e.problem.detail ?? e.problem.title ?? e.message) : e instanceof Error ? e.message : String(e);
}

async function boot() {
  const status = $("engine");
  try {
    const info = await transport.boot();
    await installBundledAdventures(referee);
    status.textContent = `Ready · bxapi ${info.bxapi} · osrlib ${info.osrlib}`;
    status.className = "engine ok";
  } catch (e) {
    status.textContent = e instanceof EngineInUseError ? e.message : `The rules engine didn't start: ${problem(e)}`;
    status.className = "engine bad";
    return;
  }
  const last = localStorage.getItem("bx.game.session");
  if (last && new URLSearchParams(location.search).has("continue")) await openGame(last).catch(() => showTitle());
  else await showTitle();
}

async function showTitle() {
  game.close();
  $("play").hidden = true;
  $("title").hidden = false;
  document.title = "BX";
  await Promise.all([drawSessions(), drawAdventures(), drawRoster(), drawSaves()]);
}

async function openGame(sessionId: string) {
  await game.open(sessionId);
  $("title").hidden = true;
  $("play").hidden = false;
  document.title = `${game.view?.adventure_name ?? "BX"} · BX`;
  await play.opened();
}

async function drawSessions() {
  const list = await player.call("list_sessions", { query: { limit: 50 } });
  const live = list.items.filter((s: SessionInfo) => !s.ended);
  $("continue-card").hidden = !live.length;
  $("sessions").replaceChildren(
    ...live.map((s) =>
      h(
        "li",
        {},
        h("div", { class: "grow" }, s.name, h("small", { textContent: `${s.mode} · ${new Date(s.updated_at ?? s.created_at ?? Date.now()).toLocaleString()}` })),
        h("button", { type: "button", class: "primary", textContent: "Continue", onclick: () => void openGame(s.id) }),
        h("button", {
          type: "button",
          class: "quiet",
          textContent: "✕",
          title: "Abandon this game",
          "aria-label": `Abandon ${s.name}`,
          onclick: async () => {
            if (!confirm(`Abandon "${s.name}"? Saved games stay.`)) return;
            await player.call("delete_session", { path: { session_id: s.id } });
            await drawSessions();
          },
        }),
      ),
    ),
  );
}

async function drawAdventures() {
  const list = await player.call("list_adventures", { query: { limit: 200 } });
  const sel = $<HTMLSelectElement>("adventure");
  const prev = sel.value || localStorage.getItem("bx.game.adventure") || "builtin-barrow";
  sel.replaceChildren(...list.items.map((a) => h("option", { value: a.id, textContent: a.name })));
  if (list.items.some((a) => a.id === prev)) sel.value = prev;
  const about = () => {
    const a = list.items.find((x) => x.id === sel.value);
    $("adventure-about").textContent = a?.description ?? "";
    localStorage.setItem("bx.game.adventure", sel.value);
  };
  sel.onchange = about;
  about();
}

async function drawRoster() {
  const list = await player.call("list_characters", { query: { limit: 200 } });
  partyOrder = partyOrder.filter((id) => list.items.some((c) => c.id === id));
  const draw = () => {
    localStorage.setItem("bx.game.party", JSON.stringify(partyOrder));
    $("roster-pick").replaceChildren(
      ...list.items.map((c) => {
        const pos = partyOrder.indexOf(c.id);
        const box = h("input", {
          type: "checkbox",
          checked: pos >= 0,
          disabled: pos < 0 && partyOrder.length >= 6,
          "aria-label": `Take ${c.name}`,
          onchange: () => {
            partyOrder = pos >= 0 ? partyOrder.filter((id) => id !== c.id) : [...partyOrder, c.id];
            draw();
          },
        });
        return h(
          "li",
          { onclick: (e: Event) => e.target === e.currentTarget && box.click() },
          h("span", { class: "order", textContent: pos >= 0 ? String(pos + 1) : "" }),
          box,
          h("div", { class: "grow" }, c.name, h("small", { textContent: `${c.class_id} ${c.level} · ${c.max_hp} hp` })),
          h("button", {
            type: "button",
            class: "quiet",
            textContent: "✕",
            title: "Delete this character",
            "aria-label": `Delete ${c.name}`,
            onclick: async (e: Event) => {
              e.stopPropagation();
              if (!confirm(`Delete ${c.name}? Games already started keep their copy.`)) return;
              await player.call("delete_character", { path: { character_id: c.id } });
              partyOrder = partyOrder.filter((id) => id !== c.id);
              await drawRoster();
            },
          }),
        );
      }),
    );
    if (!list.items.length) $("roster-pick").append(h("li", {}, h("span", { class: "grow hint", textContent: "No characters yet. Create the sample party to start." })));
    $<HTMLButtonElement>("begin").disabled = !partyOrder.length;
  };
  draw();
}

async function drawSaves() {
  const list = await player.call("list_saves", { query: { limit: 50 } });
  $("saves-card").hidden = !list.items.length;
  $("saves").replaceChildren(
    ...list.items.map((s) =>
      h(
        "li",
        {},
        h("div", { class: "grow" }, s.label ?? "Saved game", h("small", { textContent: `${s.adventure_name} · ${s.mode} · ${new Date(s.created_at).toLocaleString()}` })),
        h("button", {
          type: "button",
          textContent: "Load",
          onclick: async () => {
            const restored = await player.call("restore_save", { path: { save_id: s.id }, body: {} });
            await openGame(restored.id);
          },
        }),
      ),
    ),
  );
}

$("sample-party").addEventListener("click", async (e) => {
  const b = e.currentTarget as HTMLButtonElement;
  b.disabled = true;
  try {
    partyOrder = await createSampleParty(player);
    await drawRoster();
  } catch (err) {
    alert(`Couldn't create the party: ${problem(err)}`);
  } finally {
    b.disabled = false;
  }
});

$("begin").addEventListener("click", async () => {
  const adventure_id = $<HTMLSelectElement>("adventure").value;
  try {
    const s = await player.call("create_session", { body: { adventure_id, character_ids: partyOrder } });
    await openGame(s.id);
  } catch (err) {
    alert(`Couldn't start: ${problem(err)}`);
  }
});

Object.assign(window, { bx: { game, player, referee, openGame, showTitle } });
void boot();
