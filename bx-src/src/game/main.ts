import { preference, stringList } from "./preferences";
import { exportBackup, importBackup } from "./backup";
import { carryEdition } from "../module/revisions";
import { developerMode } from "../developer";
import { readDocument } from "../module/guard";
import { carryParty } from "./journey";
// BX: boot the rules engine, then the title screen (continue, load, or start an adventure) and the
// UA-style play screen.
import "@fontsource/cinzel/700.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";
import { adventureIcon, adventureIconId } from "../art/adventure-icons";
import { titleBanner } from "../art/backdrops";
import { ApiError, BxApi, type SessionInfo } from "../engine/api";
import { rulesetFor } from "./tactical";
import { ontoTheGrid } from "./onto-the-grid";
import { moveFloorItems } from "./floor-items";
import { EngineInUseError, LocalTransport } from "../engine/local-engine";
import { showBootProgress } from "../engine/boot-bar";
import { registerOfflineCache } from "../engine/offline";
import { CreateScreen } from "./create";
import { $, h } from "./dom";
import { lookFor, portraitSvg, svgEl } from "./looks";
import { PlayScreen } from "./play";
import { adventureChoices, createSampleParty, installBundledAdventures, installTestWorld, isBundled, recommendedLevel } from "./setup";
import { TOP_LEVEL } from "./premades/levels";
import { DEFAULT_SLOTS, canLevelUp, hasChanged, levelUp } from "./premades/pool";
import { CLASS_NAMES } from "./premades/spec";
import { characters, MAX_CHARACTERS } from "./company";
import { Game } from "./store";

import { archiveModule, ModuleError, exportModule, importModule, sidecarFor } from "../module/bxmod";
import type { Issue } from "../module/sidecar";

const transport = new LocalTransport();
const player = new BxApi(transport, "player");
const referee = new BxApi(transport, "referee");
const game = new Game(player);
const play = new PlayScreen(game, () => void showTitle(), chooseJourney);
const create = new CreateScreen(player, (id) => {
  if (id && partyOrder.length < MAX_CHARACTERS) partyOrder = [...partyOrder, id];
  void showTitle();
});

interface SavedParty {
  name: string;
  ids: string[];
}
const PARTIES = "bx.game.parties";
const savedParties = (): SavedParty[] => preference(PARTIES, (v): v is SavedParty[] =>
  Array.isArray(v) && v.every(p => typeof p?.name === "string" && stringList(p.ids)), []);

/** The ticked characters, in marching order. */
let partyOrder: string[] = preference("bx.game.party", stringList, []);

function problem(e: unknown) {
  return e instanceof ApiError ? (e.problem.detail ?? e.problem.title ?? e.message) : e instanceof Error ? e.message : String(e);
}

async function boot() {
  const status = $("engine");
  const bar = showBootProgress(transport, status);
  try {
    const info = await transport.boot();
    bar.done();
    status.textContent = "Installing the adventures…";
    await installBundledAdventures(referee);
    const test = await installTestWorld(referee, new URLSearchParams(location.search).get("test"));
    if (test) localStorage.setItem("bx.game.adventure", test);
    registerOfflineCache();
    status.textContent = `Ready · bxapi ${info.bxapi} · osrlib ${info.osrlib}`;
    status.className = "engine ok";
  } catch (e) {
    bar.done();
    status.textContent = e instanceof EngineInUseError ? e.message : `The rules engine didn't start: ${problem(e)}`;
    status.className = "engine bad";
    $("adventures").replaceChildren(
      h("p", {
        class: "hint",
        textContent: "The adventures can't load until the rules engine starts.",
      }),
    );
    $("adventures").removeAttribute("aria-busy");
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
  // A game from before every battle was on the grid is moved onto it first (game/onto-the-grid.ts).
  const moved = await ontoTheGrid(referee, sessionId);
  if (moved) {
    moveFloorItems(sessionId, moved.id);
    if (localStorage.getItem("bx.game.session") === sessionId) localStorage.setItem("bx.game.session", moved.id);
    sessionId = moved.id;
  }
  await game.open(sessionId);
  if (moved)
    game.say(
      moved.leftFight
        ? "BX now fights every battle on the grid. This game was in a battle on the old battle board, so the party has drawn back from it; the monsters are still there."
        : "BX now fights every battle on the grid, and this game's battles will be fought there too.",
      "info",
    );
  $("title").hidden = true;
  $("play").hidden = false;
  document.title = `${game.view?.adventure_name ?? "BX"} · BX`;
  await play.opened();
}

async function drawSessions() {
  const list = await player.call("list_sessions", { query: { limit: 200 } });
  const live = list.items.filter((s: SessionInfo) => !s.ended || s.mode === "victory");
  $("sessions").replaceChildren(
    ...(live.length
      ? []
      : [
          h(
            "li",
            { class: "empty" },
            h("span", {
              class: "grow hint",
              textContent: "No games in progress. Choose an adventure and a party to begin one.",
            }),
          ),
        ]),
    ...live.map((s) =>
      h(
        "li",
        {},
        iconFor(s.adventure_name, 40),
        h(
          "div",
          { class: "grow" },
          s.name,
          h("small", {
            textContent: `${s.mode} · ${new Date(s.updated_at ?? s.created_at ?? Date.now()).toLocaleString()}`,
          }),
        ),
        h("button", {
          type: "button",
          class: "primary",
          textContent: s.mode === "victory" ? "Next adventure" : "Continue",
          onclick: () => s.mode === "victory" ? chooseJourney(s.id) : void openGame(s.id),
        }),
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

/** The adventure chosen in the picker: what Begin starts and Export writes. */
let chosen: { id: string; name: string } | null = null;

/** An adventure's picture: its sidecar's choice, or a default. */
function iconFor(name: string, size: number): HTMLElement {
  return h("span", {
    class: "adv-icon",
    "aria-hidden": "true",
    innerHTML: adventureIcon(adventureIconId(sidecarFor(name)?.title?.icon), size),
  });
}

function chooseJourney(sessionId: string) {
  if (document.querySelector("dialog.journey")) return;
  const dialog = h("dialog", { class: "card journey", "aria-labelledby": "journey-title" });
  const heading = h("h2", { id: "journey-title", textContent: "Next adventure" });
  const info = h("p", { textContent: "Gathering the party…" });
  const options = h("select", { "aria-label": "Destination" });
  const cancel = h("button", { type: "button", textContent: "Cancel", onclick: () => dialog.close() });
  const begin = h("button", { type: "button", class: "primary", textContent: "Travel with this party", disabled: true });
  const status = h("p", { class: "hint", role: "status" });
  dialog.append(heading, info, options, status, h("div", { class: "journey-actions" }, cancel, begin));
  dialog.onclose = () => dialog.remove();
  dialog.oncancel = (e) => { if (cancel.disabled) e.preventDefault(); };
  document.body.append(dialog);
  dialog.showModal();
  void Promise.all([
    player.call("get_player_view", { path: { session_id: sessionId } }),
    player.call("list_adventures", { query: { limit: 200 } }),
  ]).then(([view, all]) => {
    const from = view.adventure_name;
    const destinations = all.items.filter((a): a is typeof a & { id: string } => !!a.id && !a.id.startsWith("builtin-") && a.name !== from)
      .sort((a, b) => recommendedLevel(a.name) - recommendedLevel(b.name));
    info.replaceChildren(h("strong", { textContent: from }), h("br"), characters(view).map(m => m.name + " Lv " + m.level).join("   /   "));
    for (const a of destinations) options.add(new Option((isBundled(a.name) ? "Level " + recommendedLevel(a.name) + " — " : "") + a.name, a.id));
    const partyLevel = Math.round(characters(view).reduce((sum, member) => sum + member.level, 0) / characters(view).length);
    const suggested = Math.max(partyLevel, recommendedLevel(from) + 1);
    const next = destinations.find(a => isBundled(a.name) && recommendedLevel(a.name) === suggested);
    if (next) options.value = next.id;
    else options.add(new Option("Choose an adventure", "", true, true), 0);
    options.onchange = () => { begin.disabled = !options.value; };
    begin.disabled = !options.value;
    status.textContent = destinations.length ? "Keep your characters, XP, gold, gear and spells. Your completed game stays here." : "Install another adventure to continue.";
    begin.onclick = async () => {
      const destination = destinations.find(a => a.id === options.value);
      if (!destination || begin.disabled) return;
      begin.disabled = cancel.disabled = options.disabled = true;
      status.textContent = "Travelling to " + destination.name + "…";
      try {
        const session = await carryParty(player, sessionId, destination);
        dialog.close();
        await openGame(session.id);
      } catch (e) {
        begin.disabled = cancel.disabled = options.disabled = false;
        if (dialog.open) status.textContent = problem(e);
        else alert("Couldn't open the next adventure: " + problem(e));
      }
    };
  }).catch(e => { info.textContent = problem(e); });
}

async function drawAdventures() {
  const all = await player.call("list_adventures", { query: { limit: 200 } });
  const list = adventureChoices(all.items, chosen?.id ?? localStorage.getItem("bx.game.adventure"));
  const { pick } = list;
  chosen = pick ? { id: pick.id, name: pick.name } : null;
  if (chosen) localStorage.setItem("bx.game.adventure", chosen.id);
  if (!$("sample-builder").hidden) drawSampleLevels();
  const tiles = list.items.map((a) =>
    h(
      "button",
      {
        type: "button",
        role: "radio",
        class: a.id === chosen?.id ? "adventure-tile on" : "adventure-tile",
        "aria-checked": String(a.id === chosen?.id),
        onclick: () => {
          chosen = { id: a.id, name: a.name };
          localStorage.setItem("bx.game.adventure", a.id);
          void drawAdventures();
        },
      },
      iconFor(a.name, 88),
      h("span", { class: "adventure-name", textContent: a.name }),
      isBundled(a.name) ? h("small", { class: "adventure-level", textContent: "Start at level " + recommendedLevel(a.name) }) : null,
    ),
  );
  $("adventures").replaceChildren(...tiles);
  $("adventures").removeAttribute("aria-busy");
  const a = list.items.find((x) => x.id === chosen?.id);
  const t = a ? sidecarFor(a.name)?.title : undefined;
  $("adventure-about").textContent = [t?.subtitle, a?.description, t?.credits].filter(Boolean).join(" · ");
  $("chosen").replaceChildren(
    ...(a
      ? [
          iconFor(a.name, 48),
          h(
            "span",
            {},
            h("strong", { textContent: a.name }),
            h("small", {
              textContent: t?.subtitle ?? "Tick the party to take.",
            }),
          ),
        ]
      : [
          h("span", {
            class: "hint",
            textContent: "Choose an adventure above.",
          }),
        ]),
  );
  $<HTMLButtonElement>("begin").disabled = !partyOrder.length || !chosen;
  $<HTMLButtonElement>("export-module").disabled = !chosen;
  // BX reinstalls the adventures it ships on every boot, so those can't be deleted.
  const del = $<HTMLButtonElement>("delete-module");
  del.disabled = !chosen || isBundled(chosen.name);
  del.title = chosen && isBundled(chosen.name) ? "BX ships this adventure, so it can't be deleted" : "Delete the chosen adventure from this browser";
}

/** Delete an installed adventure, and the games in progress that play it. Saved games are kept. */
async function deleteAdventure(id: string, name: string) {
  const sessions = (await player.call("list_sessions", { query: { limit: 200 } })).items.filter((s) => !s.ended && s.adventure_id === id);
  const games = sessions.length ? ` Its ${sessions.length === 1 ? "game" : `${sessions.length} games`} in progress will be deleted too.` : "";
  if (!confirm(`Delete "${name}" from this browser?${games} Saved games are kept. A module you made stays in the module editor.`)) return;
  await archiveModule(id, name);
  for (const s of sessions) await player.call("delete_session", { path: { session_id: s.id } });
  await referee.call("delete_adventure", { path: { adventure_id: id } });
  if (chosen?.id === id) chosen = null;
  await Promise.all([drawAdventures(), drawSessions()]);
}

async function drawRoster() {
  const list = await player.call("list_characters", { query: { limit: 200 } });
  partyOrder = partyOrder.filter((id) => list.items.some((c) => c.id === id));
  /** Move a ticked member to another place in the marching order. */
  const move = (id: string, to: number) => {
    const rest = partyOrder.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
    partyOrder = rest;
    draw();
    (document.querySelector(`#roster-pick [data-id="${id}"] .grip`) as HTMLElement | null)?.focus();
  };
  const draw = () => {
    localStorage.setItem("bx.game.party", JSON.stringify(partyOrder));
    // The party first, in marching order from 1 down, then everyone else.
    const byId = new Map(list.items.map((c) => [c.id, c]));
    const shown = [...partyOrder.map((id) => byId.get(id)!), ...list.items.filter((c) => !partyOrder.includes(c.id))];
    $("roster-pick").replaceChildren(
      ...shown.map((c) => {
        const pos = partyOrder.indexOf(c.id);
        const grip =
          pos >= 0
            ? h("button", {
                type: "button",
                class: "quiet grip",
                textContent: "⠿",
                title: "Drag to change the marching order (or use the arrow keys)",
                "aria-label": `${c.name}, number ${pos + 1} in the marching order. Use the up and down arrow keys to move.`,
                onclick: (e: Event) => e.stopPropagation(),
                onkeydown: (e: KeyboardEvent) => {
                  if (e.key === "ArrowUp" && pos > 0) move(c.id, pos - 1);
                  else if (e.key === "ArrowDown" && pos < partyOrder.length - 1) move(c.id, pos + 1);
                  else return;
                  e.preventDefault();
                },
              })
            : h("span", { class: "grip-space" });
        const box = h("input", {
          type: "checkbox",
          checked: pos >= 0,
          disabled: pos < 0 && partyOrder.length >= MAX_CHARACTERS,
          "aria-label": `Take ${c.name}`,
          onchange: () => {
            partyOrder = pos >= 0 ? partyOrder.filter((id) => id !== c.id) : [...partyOrder, c.id];
            draw();
          },
        });
        const li = h(
          "li",
          {
            "data-id": c.id,
            class: pos >= 0 ? "member" : "",
            onclick: (e: Event) => e.target === e.currentTarget && box.click(),
          },
          grip,
          h("span", {
            class: "order",
            textContent: pos >= 0 ? String(pos + 1) : "",
          }),
          box,
          svgEl(portraitSvg(lookFor(c.name, c.id), 36, c.class_id)),
          h(
            "div",
            { class: "grow" },
            c.name,
            h("small", {
              textContent: `${c.class_id} ${c.level} · ${c.max_hp} hp`,
            }),
          ),
          canLevelUp(c)
            ? h("button", {
                type: "button",
                class: "small levelup",
                textContent: "Level Up",
                title: `Swap in the premade ${c.name} at level ${c.level + 1}`,
                "aria-label": `Level up ${c.name} to level ${c.level + 1}`,
                onclick: async (e: Event) => {
                  e.stopPropagation();
                  const button = e.currentTarget as HTMLButtonElement;
                  button.disabled = true;
                  try {
                    if ((await hasChanged(player, c.id)) && !confirm(`${c.name} has changed since being made. Level up anyway? The premade level ${c.level + 1} ${c.name} takes this one's place, without what has changed. Games already started keep their copy.`)) {
                      button.disabled = false;
                      return;
                    }
                    const id = await levelUp(referee, c.id);
                    // The new character takes the old one's place: in the marching order and in saved parties.
                    partyOrder = partyOrder.map((x) => (x === c.id ? id : x));
                    const parties = savedParties();
                    if (parties.some((p) => p.ids.includes(c.id))) localStorage.setItem(PARTIES, JSON.stringify(parties.map((p) => ({ ...p, ids: p.ids.map((x) => (x === c.id ? id : x)) }))));
                    await drawRoster();
                    (document.querySelector(`#roster-pick [data-id="${id}"] .levelup`) as HTMLElement | null)?.focus();
                  } catch (err) {
                    alert(`Couldn't level up ${c.name}: ${problem(err)}`);
                    button.disabled = false;
                  }
                },
              })
            : "",
          h("button", {
            type: "button",
            class: "quiet",
            textContent: "✕",
            title: "Delete this character",
            "aria-label": `Delete ${c.name}`,
            onclick: async (e: Event) => {
              e.stopPropagation();
              if (!confirm(`Delete ${c.name}? Games already started keep their copy.`)) return;
              await player.call("delete_character", {
                path: { character_id: c.id },
              });
              partyOrder = partyOrder.filter((id) => id !== c.id);
              await drawRoster();
            },
          }),
        );
        if (pos >= 0) dragToReorder(li, c.id, move);
        return li;
      }),
    );
    if (!list.items.length)
      $("roster-pick").append(
        h(
          "li",
          {},
          h("span", {
            class: "grow hint",
            textContent: "No characters yet. Create the sample party to start.",
          }),
        ),
      );
    $<HTMLButtonElement>("begin").disabled = !partyOrder.length || !chosen;
    drawParties(list.items.map((c) => c.id));
  };
  draw();
}

/**
 * Drag a party member up or down to change the marching order: by the row with a mouse, by its grip with a finger. The drag
 * starts once the pointer has moved a few pixels, so a click still ticks the box; a line shows where it
 * will land among the other members.
 */
function dragToReorder(li: HTMLElement, id: string, move: (id: string, to: number) => void) {
  li.addEventListener("pointerdown", (down) => {
    const target = down.target as HTMLElement;
    if (down.button !== 0 || target.closest("input, button:not(.grip)")) return;
    // A finger drags from the grip, so swiping elsewhere on the list still scrolls the page.
    if (down.pointerType !== "mouse" && !target.closest(".grip")) return;
    const list = li.parentElement!;
    const rows = () => [...list.querySelectorAll<HTMLElement>("li.member")].filter((r) => r !== li);
    let started = false;
    let landing = 0;
    const mark = (y: number) => {
      const others = rows();
      landing = others.filter((r) => {
        const b = r.getBoundingClientRect();
        return y > b.top + b.height / 2;
      }).length;
      others.forEach((r, i) => {
        r.classList.toggle("above", i === landing);
        r.classList.toggle("below", i === landing - 1 && landing === others.length);
      });
    };
    const onMove = (e: PointerEvent) => {
      if (!started) {
        if (Math.abs(e.clientY - down.clientY) < 6) return;
        started = true;
        li.classList.add("dragging");
      }
      e.preventDefault();
      li.style.transform = `translateY(${e.clientY - down.clientY}px)`;
      mark(e.clientY);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (!started) return;
      // Swallow the click that follows the drop, so it doesn't tick or untick a box where the pointer let go.
      const swallow = (e: Event) => e.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => {
        window.removeEventListener("click", swallow, { capture: true });
        move(id, landing);
      });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });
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
          partyOrder = ids.slice(0, MAX_CHARACTERS);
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

const importButton = $<HTMLButtonElement>("restore-backup");
const backupFile = $<HTMLInputElement>("backup-file");
importButton.onclick = () => backupFile.click();
backupFile.onchange = async () => {
  const file = backupFile.files?.[0];
  backupFile.value = "";
  if (!file) return;
  importButton.disabled = true;
  try {
    const save = await importBackup(referee, await readDocument(file, 16 * 1024 * 1024));
    $("backup-status").textContent = `Imported ${save.label ?? save.adventure_name} as a new save.`;
    await drawSaves();
  } catch (e) {
    $("backup-status").textContent = `Backup import failed. ${problem(e)}`;
  } finally {
    importButton.disabled = false;
  }
};

async function drawSaves() {
  importButton.disabled = false;
  const list = await player.call("list_saves", { query: { limit: 50 } });
  $("saves-card").hidden = !list.items.length;
  $("saves").replaceChildren(
    ...list.items.map((s) =>
      h(
        "li",
        {},
        iconFor(s.adventure_name, 40),
        h(
          "div",
          { class: "grow" },
          s.label ?? "Saved game",
          h("small", {
            textContent: `${s.adventure_name} · ${s.mode} · ${new Date(s.created_at).toLocaleString()}`,
          }),
        ),
        h("button", {
          type: "button",
          textContent: "Load",
          onclick: async () => {
            try {
              const restored = await player.call("restore_save", { path: { save_id: s.id }, body: {} });
              if (!restored.adventure_id) await carryEdition(s.id, restored.id);
              await openGame(restored.id);
            } catch (err) {
              alert(`Couldn't load the save. The original has been kept. ${problem(err)}`);
            }
          },
        }),
        h("button", {
          type: "button",
          class: "quiet small",
          textContent: "Back up",
          "aria-label": `Back up ${s.label ?? s.adventure_name}`,
          onclick: async () => {
            try {
              const text = await exportBackup(referee, s);
              const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
              h("a", { href: url, download: `BX-${(s.label || s.adventure_name).replace(/[^a-z0-9_-]+/gi, "-")}-${s.id}.json` }).click();
              setTimeout(() => URL.revokeObjectURL(url), 30000);
            } catch (err) {
              alert(`Couldn't back up this save. ${problem(err)}`);
            }
          },
        }),
        h("button", {
          type: "button",
          class: "quiet small",
          textContent: "Delete",
          "aria-label": `Delete ${s.label ?? "saved game"} from ${new Date(s.created_at).toLocaleString()}`,
          onclick: async (event: MouseEvent) => {
            const button = event.currentTarget as HTMLButtonElement;
            const description = `"${s.label ?? "Saved game"}" · ${s.adventure_name} · ${new Date(s.created_at).toLocaleString()}`;
            if (!confirm(`Permanently delete this save?\n\n${description}\n\nYour game in progress and other saves will stay.`)) return;
            button.disabled = true;
            try {
              await player.call("delete_save", { path: { save_id: s.id } });
            } catch (err) {
              button.disabled = false;
              alert(`Couldn't delete the save. ${problem(err)}`);
              return;
            }
            button.closest("li")?.remove();
            $("saves-card").hidden = !$("saves").childElementCount;
            await drawSaves().catch(err => alert(`Save deleted. Couldn't refresh the list. ${problem(err)}`));
          },
        }),
      ),
    ),
  );
}

// The sample party: a class for each of the six places, each filled with a premade of that class.
// The picks are kept for next time, in bx.game.samplepicks.
function drawSampleLevels() {
  const recommended = recommendedLevel(chosen?.name ?? "");
  $("sample-level").replaceChildren(
    ...Array.from({ length: TOP_LEVEL }, (_, i) =>
      h("option", { value: String(i + 1), selected: i + 1 === recommended, textContent: String(i + 1) + (recommended === i + 1 ? " (recommended)" : "") }),
    ),
  );
}
const SAMPLE_PICKS = "bx.game.samplepicks";
const sampleSlots = ((saved: unknown) =>
  Array.isArray(saved) && saved.length === 6 && saved.every((c) => typeof c === "string" && Object.hasOwn(CLASS_NAMES, c)) ? (saved as string[]) : [...DEFAULT_SLOTS])(preference(SAMPLE_PICKS, stringList, []));
$("sample-party").addEventListener("click", () => {
  const box = $("sample-builder");
  box.hidden = !box.hidden;
  if (box.hidden) return;
  drawSampleLevels();
  $("sample-slots").replaceChildren(
    ...sampleSlots.map((cls, i) =>
      h(
        "li",
        {},
        h(
          "select",
          {
            "aria-label": `Place ${i + 1}`,
            onchange: (e: Event) => {
              sampleSlots[i] = (e.target as HTMLSelectElement).value;
              localStorage.setItem(SAMPLE_PICKS, JSON.stringify(sampleSlots));
            },
          },
          ...Object.entries(CLASS_NAMES).map(([id, name]) => h("option", { value: id, textContent: name, selected: id === cls })),
        ),
      ),
    ),
  );
  ($("sample-slots").querySelector("select") as HTMLSelectElement).focus();
});
$("sample-cancel").addEventListener("click", () => void ($("sample-builder").hidden = true));
$("sample-create").addEventListener("click", async (e) => {
  const b = e.currentTarget as HTMLButtonElement;
  b.disabled = true;
  try {
    // Importing a character document is the referee's to do.
    partyOrder = await createSampleParty(referee, sampleSlots, Number(($("sample-level") as HTMLSelectElement).value));
    $("sample-builder").hidden = true;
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
    ...issues.map((i) =>
      h("li", {
        class: i.level,
        textContent: `${i.level === "error" ? "Error" : "Warning"} · ${i.path || "module"}: ${i.message}`,
      }),
    ),
  );
}

$("import-module").addEventListener("click", () => $<HTMLInputElement>("module-file").click());
$("module-file").addEventListener("change", async (e) => {
  const input = e.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const r = await importModule(referee, await readDocument(file), name => confirm(`Replace the installed adventure “${name}”? Existing games and saves will be kept.`));
    showIssues(r.issues, `Installed "${r.name}"${r.hasSidecar ? " with its BX events" : " (rules only, default presentation)"}.`);
    localStorage.setItem("bx.game.adventure", r.adventureId);
    chosen = { id: r.adventureId, name: r.name };
    await drawAdventures();
  } catch (err) {
    if (err instanceof ModuleError) showIssues(err.issues, `"${file.name}" wasn't installed:`);
    else showIssues([], `"${file.name}" wasn't installed: ${problem(err)}`);
  }
});

$("delete-module").addEventListener("click", () => {
  if (chosen && !isBundled(chosen.name)) void deleteAdventure(chosen.id, chosen.name).catch((err) => showIssues([], `Couldn't delete: ${problem(err)}`));
});

$("export-module").addEventListener("click", async () => {
  try {
    if (!chosen) return;
    const { name, text } = await exportModule(referee, chosen.id);
    const a = h("a", {
      href: URL.createObjectURL(new Blob([text], { type: "application/json" })),
      download: `${name.replace(/[^\w-]+/g, "-").toLowerCase()}.bxmod`,
    }) as HTMLAnchorElement;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (err) {
    showIssues([], `Couldn't export: ${problem(err)}`);
  }
});

$("new-character").addEventListener("click", () => void create.open().catch((e) => alert(`Couldn't open character creation: ${problem(e)}`)));

$("begin").addEventListener("click", async () => {
  if (!chosen) return;
  const adventure_id = chosen.id;
  const ruleset = rulesetFor(sidecarFor(chosen.name)?.ruleset ?? null);
  try {
    const s = await player.call("create_session", {
      body: { adventure_id, character_ids: partyOrder, ruleset },
    });
    await openGame(s.id);
  } catch (err) {
    alert(`Couldn't start: ${problem(err)}`);
  }
});

if (developerMode()) Object.assign(window, { bx: { game, player, referee, openGame, showTitle } });
if (developerMode() && import.meta.env.PROD) {
  $("disable-dev").hidden = false;
  $("disable-dev").onclick = () => { sessionStorage.removeItem("bx.developer"); location.reload(); };
}
void boot();

// The title screen's banner.
{
  const h1 = document.querySelector<HTMLElement>("#title .brand h1");
  if (h1) {
    h1.innerHTML = titleBanner("BX");
    h1.classList.add("has-banner");
  }
}
