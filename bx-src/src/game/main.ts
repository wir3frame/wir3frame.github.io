// BX: boot the rules engine, then the title screen (continue, load, or start an adventure) and the
// UA-style play screen.
import "@fontsource/cinzel/700.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";
import { titleBanner } from "../art/backdrops";
import { ApiError, BxApi, type SessionInfo } from "../engine/api";
import { EngineInUseError, LocalTransport } from "../engine/local-engine";
import { CreateScreen } from "./create";
import { $, h } from "./dom";
import { lookFor, portraitSvg, svgEl } from "./looks";
import { PlayScreen } from "./play";
import { createSampleParty, installBundledAdventures } from "./setup";
import { Game } from "./store";

import { ModuleError, exportModule, importModule, sidecarFor } from "../module/bxmod";
import type { Issue } from "../module/sidecar";

const transport = new LocalTransport();
const player = new BxApi(transport, "player");
const referee = new BxApi(transport, "referee");
const game = new Game(player);
const play = new PlayScreen(game, () => void showTitle());
const create = new CreateScreen(player, (id) => {
  if (id && partyOrder.length < 6) partyOrder = [...partyOrder, id];
  void showTitle();
});

interface SavedParty {
  name: string;
  ids: string[];
}
const PARTIES = "bx.game.parties";
const savedParties = (): SavedParty[] => JSON.parse(localStorage.getItem(PARTIES) ?? "[]") as SavedParty[];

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
  $("create").hidden = true;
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
    const t = a ? sidecarFor(a.name)?.title : undefined;
    $("adventure-about").textContent = [t?.subtitle, a?.description, t?.credits].filter(Boolean).join(" · ");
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
          svgEl(portraitSvg(lookFor(c.name, c.id), 36, c.class_id)),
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
    drawParties(list.items.map((c) => c.id));
  };
  draw();
}

/** Saved parties: named lists of characters to tick in one go. */
function drawParties(existing: string[]) {
  const parties = savedParties();
  const write = (p: SavedParty[]) => localStorage.setItem(PARTIES, JSON.stringify(p));
  const chips = parties.map((p, i) => {
    const ids = p.ids.filter((id) => existing.includes(id));
    return h(
      "span",
      { class: "chip" },
      h("button", {
        type: "button",
        class: "small",
        textContent: `${p.name} (${ids.length})`,
        title: "Tick this party",
        disabled: !ids.length,
        onclick: () => {
          partyOrder = ids.slice(0, 6);
          void drawRoster();
        },
      }),
      h("button", {
        type: "button",
        class: "quiet small",
        textContent: "✕",
        "aria-label": `Forget the party ${p.name}`,
        onclick: () => {
          write(parties.filter((_, j) => j !== i));
          drawParties(existing);
        },
      }),
    );
  });
  const save = h("button", {
    type: "button",
    class: "quiet small",
    textContent: "Save this party",
    disabled: !partyOrder.length,
    onclick: () => {
      const name = prompt("Name this party:", `Party of ${partyOrder.length}`)?.trim();
      if (!name) return;
      write([...parties.filter((p) => p.name !== name), { name, ids: [...partyOrder] }]);
      drawParties(existing);
    },
  });
  $("parties").replaceChildren(...(chips.length ? [h("span", { class: "hint", textContent: "Saved parties:" })] : []), ...chips, save);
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

// Modules: import a .bxmod (or a plain osrlib adventure document), export the chosen adventure.
function showIssues(issues: Issue[], heading: string) {
  const ul = $("module-issues");
  ul.hidden = !issues.length && !heading;
  ul.replaceChildren(
    ...(heading ? [h("li", { class: "head", textContent: heading })] : []),
    ...issues.map((i) => h("li", { class: i.level, textContent: `${i.level === "error" ? "Error" : "Warning"} · ${i.path || "module"}: ${i.message}` })),
  );
}

$("import-module").addEventListener("click", () => $<HTMLInputElement>("module-file").click());
$("module-file").addEventListener("change", async (e) => {
  const input = e.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const r = await importModule(referee, await file.text());
    showIssues(r.issues, `Installed "${r.name}"${r.hasSidecar ? " with its BX events" : " (rules only, default presentation)"}.`);
    localStorage.setItem("bx.game.adventure", r.adventureId);
    $<HTMLSelectElement>("adventure").value = r.adventureId;
    await drawAdventures();
  } catch (err) {
    if (err instanceof ModuleError) showIssues(err.issues, `"${file.name}" wasn't installed:`);
    else showIssues([], `"${file.name}" wasn't installed: ${problem(err)}`);
  }
});

$("export-module").addEventListener("click", async () => {
  try {
    const { name, text } = await exportModule(referee, $<HTMLSelectElement>("adventure").value);
    const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: `${name.replace(/[^\w-]+/g, "-").toLowerCase()}.bxmod` }) as HTMLAnchorElement;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (err) {
    showIssues([], `Couldn't export: ${problem(err)}`);
  }
});

$("new-character").addEventListener("click", () => void create.open().catch((e) => alert(`Couldn't open character creation: ${problem(e)}`)));

$("begin").addEventListener("click", async () => {
  const sel = $<HTMLSelectElement>("adventure");
  const adventure_id = sel.value;
  const ruleset = sidecarFor(sel.selectedOptions[0]?.textContent ?? "")?.ruleset ?? null;
  try {
    const s = await player.call("create_session", { body: { adventure_id, character_ids: partyOrder, ruleset } });
    await openGame(s.id);
  } catch (err) {
    alert(`Couldn't start: ${problem(err)}`);
  }
});

Object.assign(window, { bx: { game, player, referee, openGame, showTitle } });
void boot();

// The title screen's banner.
{
  const h1 = document.querySelector<HTMLElement>("#title .brand h1");
  if (h1) {
    h1.innerHTML = titleBanner("BX");
    h1.classList.add("has-banner");
  }
}
