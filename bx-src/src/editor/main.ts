import { preference, stringList } from "../game/preferences";
import { developerMode } from "../developer";
import { readDocument, cleanSidecar } from "../module/guard";
// The BX module editor at /bx/edit/ (PLAN Phase 7): a module manager, the adventure's global
// settings, a grid level editor with keying panels, live validation through osrlib, the level
// generator, and test play from the cursor.
import "@fontsource/cinzel/700.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";
import { ApiError, type AdventureDocument, BxApi } from "../engine/api";
import type { AreaSpec, DoorSpec, DungeonSpec, FeatureSpec, KeyedEncounter, LevelSpec, RulesetInput, TransitionSpec, TrapSpec } from "../engine/bxapi";
import { EngineInUseError, LocalTransport } from "../engine/local-engine";
import { ROOM_LEGEND, type SetPiece, compileSetPiece, setPieceFromCells, setPieceProblems } from "../module/setpiece";
import { layoutLevel } from "./layout";
import { monsterFamilies, setPieceIsoPreview } from "./setpiece-iso";
import { levelSetPieces } from "../module/setpiece-place";
import { authored } from "../module/seaworld";
import { LevelIso } from "./level-iso";
import { showBootProgress } from "../engine/boot-bar";
import { registerOfflineCache } from "../engine/offline";
import { $, h } from "../game/dom";
import { isBundled, createSampleParty, installBundledAdventures, registerBundledSidecars } from "../game/setup";
import { describeMonsters, ModuleError, copySidecar, emptySidecar, importModule, pack, sidecarFor, unpack } from "../module/bxmod";
import { type BxEvent, type Issue, type LevelDressing, type Sidecar, WALLSET_IDS, type WallsetId, validateSidecar } from "../module/sidecar";
import { type Dir, edgeKey } from "../view3d/map";
import { applyArt, areaArtPicker, artPage } from "./art";
import { ADVENTURE_ICONS, adventureIcon, adventureIconId } from "../art/adventure-icons";
import type { Ctx } from "./commands";
import { databasesPage } from "./databases";
import { cellEventsPanel, eventCells, eventsPage, openEvent } from "./events";
import { DOOR_LOOKS, FIXTURES, WALL_LOOKS, doorLookOf, fixtureOf, sideEdge, sideKey, switchFlag, wallLookOf } from "../view3d/wall-looks";
import { wallsetForLevel } from "../view3d/wallset";
import { EditorView } from "./preview3d";
import type { Action } from "../view3d/camera";
import { area, button, check, field, num, row, section, select, text } from "./form";
import { blankNarrative, descriptionVariants, oneCondition, questsPage } from "./quests";
import { pickTown, townPage } from "./town";
import { allGoods } from "../module/settlement";
import { flagHexes, pickHex, selectedHex, worldChecks, worldKey, worldPage } from "./world";
import { sitePanel } from "./site";
import { deleteDungeon } from "./site-generator";
import { homeTown } from "./world-model";
import { drawLevel, hitAt, type Hit, rectCells, sharedSide } from "./grid";
import {
  type Cell,
  type EdgePaint,
  MAX_SIZE,
  addDungeon,
  addFeature,
  addLevel,
  addStairs,
  areaAt,
  assign,
  blankAdventure,
  carve,
  edgeAt,
  featuresAt,
  fill,
  freshId,
  isFloor,
  levelOf,
  locate,
  locateText,
  newArea,
  paintEdge,
  payloadOf,
  removeArea,
  removeFeature,
  removeLevel,
  resize,
  setDoor,
  setDoorType,
  doorType,
  DOOR_TYPES,
  DEFAULT_WIZARD_LOCK,
  type DoorType,
  setGuarded,
  type Spot,
  transitionsAt,
  unassign,
} from "./model";
import { MAX_CHARACTERS } from "../game/company";
import { rulesetFor } from "../game/tactical";
import { type Project, deleteProject, getProject, listProjects, newProjectId, putProject } from "./projects";

// The engine's files sit beside the game, one folder up.
const transport = new LocalTransport(new URL("../engine/", document.baseURI).href);
const api = new BxApi(transport, "referee");

// ---- State -----------------------------------------------------------------------------------

type Tool = "select" | "room" | "paint" | "open" | "wall" | "door" | "rock" | "entrance" | "stairs" | "feature";
const TOOLS: { id: Tool; label: string; key: string; tip: string }[] = [
  { id: "select", label: "Select", key: "v", tip: "Click a cell to key it in the panel, or a door to set it up." },
  { id: "room", label: "Room", key: "r", tip: "Drag a rectangle to make a room (an area)." },
  { id: "paint", label: "Area", key: "b", tip: "Click or drag to add cells to the chosen area; Shift removes them." },
  { id: "open", label: "Passage", key: "p", tip: "Drag from cell to cell to open the way, or click an edge." },
  { id: "wall", label: "Wall", key: "l", tip: "Click an edge, or drag along grid lines, to wall it. A drag that starts mid-cell walls the edges between the cells it crosses." },
  { id: "door", label: "Door", key: "o", tip: "Click an edge for a door, then pick its type in the panel. Click a door to select it." },
  { id: "rock", label: "Rock", key: "x", tip: "Click or drag to fill cells with rock." },
  { id: "entrance", label: "Entrance", key: "e", tip: "Click the cell the party arrives on from town." },
  { id: "stairs", label: "Stairs", key: "t", tip: "Click a cell for stairs to the next level (made if needed)." },
  { id: "feature", label: "Feature", key: "f", tip: "Click a cell to add a feature." },
];
const EDGE_TOOLS: Partial<Record<Tool, EdgePaint>> = { open: "open", wall: "wall" };

interface MonsterInfo {
  id: string;
  name: string;
}

let project: Project | null = null;
type View = "settings" | "world" | "level" | "dungeon" | "town" | "events" | "quests" | "databases" | "art";
let view: View = "level";
/** How the level is shown in the centre: the map to edit, or the whole level in iso. */
let mapView: "map" | "iso" = localStorage.getItem("bx.editor.mapview") === "iso" ? "iso" : "map";
let levelIso: LevelIso | null = null;
let cur = { dungeon: "", level: 1 };
let tool: Tool = "select";
let selected: Cell | null = null;
/** The door picked on the map, by edge key, with the cell it was picked from. It shows while that
 * cell stays selected and the edge is still a door. */
let selectedDoor: { key: string; cell: Cell } | null = null;
/** The 3D view of the level, made when the editor first shows a map. */
let view3d: EditorView | null = null;

/** The wall side picked on the map: the wall on `dir` of the selected cell. */
let selectedWall: { cell: Cell; dir: Dir } | null = null;
let paintArea: string | null = null;
let issues: (Issue & { loc?: (string | number)[]; spot?: Spot; hex?: string; zone?: string })[] = [];
const undo: string[] = [];
const redo: string[] = [];
let monsters: MonsterInfo[] = [];
let equipment: MonsterInfo[] = [];
let saveTimer = 0;
let checkTimer = 0;
let checkRun = 0;

const doc = () => project!.doc;
const bx = () => project!.bx;
const dungeon = () => payloadOf(doc()).dungeons.find((d) => d.id === cur.dungeon) ?? payloadOf(doc()).dungeons[0]!;
const level = () => levelOf(doc(), dungeon().id, cur.level) ?? dungeon().levels[0]!;

function problem(e: unknown) {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : String(e);
  const fields = (e.problem as { errors?: { loc?: (string | number)[]; msg?: string }[] }).errors ?? [];
  const why = fields.map((f) => `${(f.loc ?? []).filter((x) => x !== "body").join(".")}: ${f.msg}`).join("; ");
  return why || e.problem.detail || e.problem.title || e.message;
}

function status(msg: string, kind: "" | "bad" | "ok" = "") {
  const el = $("status");
  el.textContent = msg;
  el.className = `ed-status ${kind}`;
}

// ---- Changes, undo, saving and validation ----------------------------------------------------

const snapshot = () => JSON.stringify({ doc: project!.doc, bx: project!.bx });

/** Make a change to the module: one undo step, then save, validate and redraw. */
function change(fn: () => void, redraw: "map" | "all" = "all") {
  if (!project) return;
  const before = snapshot();
  try {
    fn();
  } catch (e) {
    status(problem(e), "bad");
    return;
  }
  if (snapshot() === before) return;
  undo.push(before);
  if (undo.length > 200) undo.shift();
  redo.length = 0;
  changed(redraw);
}

function changed(redraw: "map" | "all") {
  bx().adventure = payloadOf(doc()).name;
  document.title = `${payloadOf(doc()).name} · BX editor`;
  clearTimeout(saveTimer);
  $("saved").textContent = "Saving…";
  saveTimer = window.setTimeout(() => void save().catch(err => {
    $("saved").textContent = "Not saved";
    status(`Storage error. Export the module before closing the editor. ${problem(err)}`, "bad");
  }), 400);
  clearTimeout(checkTimer);
  checkTimer = window.setTimeout(() => void validate(), 700);
  if (redraw === "all") render();
  else drawMap();
  drawUndo();
}

function restore(from: string[], to: string[]) {
  const s = from.pop();
  if (!s || !project) return;
  to.push(snapshot());
  const { doc: d, bx: b } = JSON.parse(s) as { doc: AdventureDocument; bx: Sidecar };
  project.doc = d;
  project.bx = b;
  changed("all");
}

function drawUndo() {
  ($("undo") as HTMLButtonElement).disabled = !undo.length;
  ($("redo") as HTMLButtonElement).disabled = !redo.length;
}

async function save() {
  if (!project) return;
  await putProject(project);
  localStorage.setItem("bx.editor.project", project.id);
  $("saved").textContent = `Saved ${new Date(project.updated).toLocaleTimeString()}`;
  await drawProjects();
}

/** The catalog's magic items, fetched the first time a module sells one. */
let magic: Promise<Set<string>> | null = null;
function magicIds(): Promise<Set<string>> | undefined {
  if (!allGoods(bx()).length) return undefined;
  return (magic ??= (async () => {
    const out = new Set<string>();
    for (let offset = 0; ; offset += 200) {
      const page = await api.call("list_magic_items", { query: { limit: 200, offset } });
      for (const i of page.items) out.add(i.id);
      if (page.items.length < 200) return out;
    }
  })());
}

async function validate() {
  if (!project) return;
  const run = ++checkRun;
  const out: typeof issues = [];
  try {
    const r = await api.call("validate_adventure", { body: doc() as unknown as Record<string, unknown> });
    if (!r.valid) {
      for (const e of r.errors) out.push({ level: "error", path: locate(doc(), e.loc as (string | number)[]).label, message: e.msg, loc: e.loc as (string | number)[] });
      // Content errors come as lines of text after a heading line.
      if (!r.errors.length) {
        const lines = (r.detail ?? r.code).split("\n").slice(1).filter(Boolean);
        for (const line of lines.length ? lines : [r.detail ?? r.code]) {
          const spot = locateText(doc(), line);
          // What's wrong on the map names its hexes.
          const hex = payloadOf(doc()).setting && !spot.dungeon ? /\b\d{4}\b/.exec(line)?.[0] : undefined;
          out.push({ level: "error", path: spot.label, message: line, spot, hex });
        }
      }
    }
    for (const u of r.unknown_fields) {
      const loc = u.path as (string | number)[];
      out.push({ level: "warning", path: locate(doc(), loc).label, message: `osrlib doesn't know this field (${u.model}).`, loc });
    }
  } catch (e) {
    out.push({ level: "error", path: "adventure", message: problem(e) });
  }
  const cats = { monsters: new Set(monsters.map((m) => m.id)), items: new Set(equipment.map((m) => m.id)), magic: await magicIds()?.catch(() => ((magic = null), undefined)) };
  for (const i of validateSidecar(bx(), doc(), cats)) out.push({ ...i, path: `BX: ${i.path}` });
  const world = await worldChecks(ctx);
  for (const n of world) out.push({ level: "warning", path: n.path, message: n.message, hex: n.at, zone: n.zone });
  if (run !== checkRun) return;
  issues = out;
  flagHexes(out.flatMap((i) => (i.hex ? [{ at: i.hex, zone: i.zone, path: i.path, message: i.message }] : [])));
  drawIssues();
  drawMap();
}

function drawIssues() {
  const errors = issues.filter((i) => i.level === "error").length;
  const warnings = issues.length - errors;
  $("issues-head").textContent = issues.length ? `${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}` : "No problems: osrlib accepts this adventure.";
  $("issues-head").className = errors ? "bad" : issues.length ? "warn" : "ok";
  $("issue-list").replaceChildren(
    ...issues.map((i) => {
      const spot = i.spot ?? (i.loc ? locate(doc(), i.loc) : null);
      return h(
        "li",
        { class: i.level },
        h("button", {
          type: "button",
          class: "quiet small",
          textContent: spot?.cell ? `Go to ${spot.cell[0]},${spot.cell[1]}` : i.hex && !i.zone ? `Go to ${i.hex}` : "Show",
          disabled: !spot?.dungeon && !i.hex,
          onclick: () => {
            if (i.hex) {
              pickHex(i.hex, i.zone);
              return show("world");
            }
            if (!spot?.dungeon) return;
            cur = { dungeon: spot.dungeon, level: spot.level ?? 1 };
            view = "level";
            selected = spot.cell ?? null;
            render();
          },
        }),
        h("span", { class: "where", textContent: i.path }),
        h("span", { textContent: i.message }),
      );
    }),
  );
}

/** Cells on the current level that an error points at. */
function flaggedCells(): Cell[] {
  const out: Cell[] = [];
  for (const i of issues) {
    if (!i.loc && !i.spot) continue;
    const s = i.spot ?? locate(doc(), i.loc!);
    if (s.dungeon === dungeon().id && s.level === level().number && s.cell) out.push(s.cell);
  }
  return out;
}

// ---- Projects --------------------------------------------------------------------------------

async function drawProjects() {
  const list = await listProjects();
  const sel = $<HTMLSelectElement>("project");
  sel.replaceChildren(...list.map((p) => h("option", { value: p.id, textContent: p.name, selected: p.id === project?.id })));
  if (!list.length) sel.append(h("option", { value: "", textContent: "No modules yet" }));
}

async function openProject(p: Project) {
  // Older engine documents can omit empty lists. Restore their defaults in
  // the working copy before either preview or the tree reads them.
  const adventure = payloadOf(p.doc);
  adventure.quests ??= [];
  adventure.triggers ??= [];
  adventure.monsters ??= [];
  adventure.items ??= [];
  adventure.spells ??= [];
  describeMonsters(p.doc);
  for (const dungeon of adventure.dungeons) {
    for (const level of dungeon.levels) {
      level.transitions ??= [];
      level.features ??= [];
      level.areas ??= [];
      for (const area of level.areas) area.features ??= [];
    }
  }
  project = p;
  if (p.bx) project.bx = cleanSidecar(p.bx, true);
  if (!project.bx) project.bx = emptySidecar(payloadOf(p.doc).name);
  undo.length = 0;
  redo.length = 0;
  issues = [];
  const d = payloadOf(p.doc).dungeons[0]!;
  cur = { dungeon: d.id, level: d.levels[0]!.number };
  view = "level";
  selected = null;
  selectedWall = null;
  paintArea = null;
  localStorage.setItem("bx.editor.project", p.id);
  document.title = `${payloadOf(p.doc).name} · BX editor`;
  await drawProjects();
  render();
  drawUndo();
  $("saved").textContent = `Saved ${new Date(p.updated).toLocaleTimeString()}`;
  void validate();
}

async function createProject(d: AdventureDocument, b: Sidecar | null) {
  const p: Project = { id: newProjectId(), doc: d, bx: b ?? emptySidecar(payloadOf(d).name), updated: Date.now() };
  await putProject(p);
  await openProject(p);
}

async function newModule() {
  const dlg = $<HTMLDialogElement>("new-dialog");
  const from = $<HTMLSelectElement>("new-from");
  const list = await api.call("list_adventures", { query: { limit: 200 } });
  from.replaceChildren(h("option", { value: "", textContent: "A blank adventure" }), ...list.items.map((a) => h("option", { value: a.id ?? "", textContent: `A copy of ${a.name}` })));
  $<HTMLInputElement>("new-name").value = "";
  dlg.showModal();
}

$("new-form").addEventListener("submit", async (e) => {
  const dlg = $<HTMLDialogElement>("new-dialog");
  if ((e as SubmitEvent).submitter?.getAttribute("value") === "cancel") return;
  const name = $<HTMLInputElement>("new-name").value.trim() || "A new adventure";
  const from = $<HTMLSelectElement>("new-from").value;
  dlg.close();
  try {
    if (!from) return void (await createProject(blankAdventure(name), null));
    const played = (await api.call("get_adventure_document", { path: { adventure_id: from } })) as unknown as AdventureDocument;
    // BX's extras live beside the engine's adventure, by its name: copy them along with it. The map
    // comes back as the author drew it, without the walls osrlib plays round set pieces' closed cells.
    const original = sidecarFor(payloadOf(played).name);
    const d = authored(played, original);
    const extras = copySidecar(original, name);
    payloadOf(d).name = name;
    await createProject(d, extras);
  } catch (err) {
    status(`Couldn't make the module: ${problem(err)}`, "bad");
  }
});

$("new").addEventListener("click", () => void newModule());
$("project").addEventListener("change", async (e) => {
  const id = (e.currentTarget as HTMLSelectElement).value;
  const p = id ? await getProject(id) : undefined;
  if (p) await openProject(p);
});
$("import").addEventListener("click", () => $<HTMLInputElement>("file").click());
$("file").addEventListener("change", async (e) => {
  const input = e.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const { adventure, bx: b } = unpack(await readDocument(file));
    const checked = await api.call("validate_adventure", { body: adventure as unknown as Record<string, unknown> });
    if (!checked.valid && checked.errors.length) throw new Error(checked.errors[0]!.msg);
    await createProject(adventure, b);
    status(`Imported ${file.name}.`, "ok");
  } catch (err) {
    status(`Couldn't import ${file.name}: ${problem(err)}`, "bad");
  }
});
// The adventure alone, as osrlib stores it: osr-editor and bxapi read it as it is.
$("export-adventure").addEventListener("click", () => {
  if (!project) return;
  const name = payloadOf(doc()).name;
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(doc(), null, 2)], { type: "application/json" })), download: `${freshId(name, [])}.adventure.json` }) as HTMLAnchorElement;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  status("Exported the adventure alone: no BX events, NPCs, art, rumours or hiring settings. Use .bxmod to keep those.", "ok");
});
$("export").addEventListener("click", () => {
  if (!project) return;
  const name = payloadOf(doc()).name;
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(pack(doc(), bx()), null, 2)], { type: "application/json" })), download: `${freshId(name, [])}.bxmod` }) as HTMLAnchorElement;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$("delete").addEventListener("click", async () => {
  if (!project || !confirm(`Delete the module "${payloadOf(doc()).name}" from this browser? Export it first to keep a copy.`)) return;
  await deleteProject(project.id);
  project = null;
  const list = await listProjects();
  const next = list[0] ? await getProject(list[0].id) : undefined;
  if (next) await openProject(next);
  else await createProject(blankAdventure("A new adventure"), null);
});
$("undo").addEventListener("click", () => restore(undo, redo));
$("redo").addEventListener("click", () => restore(redo, undo));

// ---- Test play -------------------------------------------------------------------------------

async function testPlay() {
  if (!project) return;
  const b = $<HTMLButtonElement>("testplay");
  b.disabled = true;
  try {
    await save();
    status("Installing the module…");
    const mod = structuredClone(pack(doc(), bx()));
    if (isBundled(mod.adventure.payload.name)) {
      mod.adventure.payload.name += " (editor test)";
      mod.bx.adventure = mod.adventure.payload.name;
    }
    const r = await importModule(api, JSON.stringify(mod), name => confirm(`Replace the installed copy of “${name}” for test play?`));
    const roster = await api.call("list_characters", { query: { limit: 200 } });
    const have = new Set(roster.items.map((c) => c.id));
    let party = preference("bx.game.party", stringList, []).filter((id) => have.has(id));
    if (!party.length) {
      status("Making a sample party…");
      party = await createSampleParty(api);
      localStorage.setItem("bx.game.party", JSON.stringify(party));
    }
    const s = await api.call("create_session", { body: { adventure_id: r.adventureId, character_ids: party.slice(0, MAX_CHARACTERS), name: `Test: ${r.name}`, ruleset: rulesetFor(bx().ruleset) } });
    if (view === "level" && selected) {
      const placed = await api.call("send_command", {
        path: { session_id: s.id },
        body: { command_type: "place_party", source: null, location: { kind: "dungeon", dungeon_id: dungeon().id, level_number: level().number, position: selected, facing: "north" } },
      });
      if (!placed.accepted) throw new Error(`The party can't stand there: ${placed.rejections.map((x) => x.code).join(", ")}`);
    }
    const hex = view === "world" ? selectedHex(ctx) : null;
    if (hex) {
      const town = payloadOf(doc()).setting!.towns.find((t) => t.at === hex);
      const placed = await api.call("send_command", {
        path: { session_id: s.id },
        body: town ? { command_type: "place_party", source: null, location: { kind: "town", town_id: town.id } } : { command_type: "place_party", source: null, location: { kind: "wilderness" }, hex },
      });
      if (!placed.accepted) throw new Error(`The party can't start on hex ${hex}: ${placed.rejections.map((x) => x.code).join(", ")}`);
    }
    localStorage.setItem("bx.game.session", s.id);
    localStorage.setItem("bx.game.adventure", r.adventureId);
    location.href = "../?continue";
  } catch (err) {
    if (err instanceof ModuleError) {
      issues = err.issues;
      drawIssues();
      status("Fix the errors below before test play.", "bad");
    } else status(`Test play failed: ${problem(err)}`, "bad");
  } finally {
    b.disabled = false;
  }
}
$("testplay").addEventListener("click", () => void testPlay());

// ---- Layout ----------------------------------------------------------------------------------

/** What the Phase 8 pages share with the editor. */
const ctx: Ctx = {
  api,
  doc,
  bx,
  project: () => project,
  change,
  status,
  render: () => render(),
  get monsters() {
    return monsters;
  },
  get equipment() {
    return equipment;
  },
  goTo(d, l, cell) {
    cur = { dungeon: d, level: l };
    view = "level";
    selected = cell ?? null;
    render();
  },
};

function show(v: View) {
  view = v;
  render();
}

const PAGES: Partial<Record<View, () => HTMLElement[]>> = {
  world: () =>
    worldPage(ctx, {
      events: () => show("events"),
      town: (id) => (pickTown(id), show("town")),
      dungeon: (id) => ctx.goTo(id, payloadOf(doc()).dungeons.find((d) => d.id === id)?.levels[0]?.number ?? 1),
      site: (id) => {
        cur = { dungeon: id, level: payloadOf(doc()).dungeons.find((d) => d.id === id)?.levels[0]?.number ?? 1 };
        show("dungeon");
      },
    }),
  town: () => townPage(ctx, () => show("events")),
  events: () => eventsPage(ctx),
  quests: () => questsPage(ctx),
  databases: () => databasesPage(ctx),
  art: () => artPage(ctx),
};

function render() {
  if (!project) return;
  applyArt(bx());
  drawTree();
  drawTools();
  const map = view === "level";
  $("map-views").hidden = !map;
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mapview]")) b.classList.toggle("active", b.dataset.mapview === mapView);
  $("map-wrap").hidden = !map || mapView !== "map";
  $("iso-wrap").hidden = !map || mapView !== "iso";
  $("view3d").hidden = !map;
  $("ed").classList.toggle("with-view", map);
  $("tools").hidden = !map || mapView !== "map";
  $("settings").hidden = map;
  $("settings").classList.toggle("wide", !!PAGES[view]);
  // The Phase 8 pages keep their own detail panel, so they take the inspector's room too.
  $("inspector").hidden = !!PAGES[view];
  $("ed").classList.toggle("no-side", !!PAGES[view]);
  if (map) drawMap();
  else if (view === "settings") drawSettings();
  else if (PAGES[view]) {
    const el = $("settings");
    const top = el.scrollTop;
    el.replaceChildren(...PAGES[view]!());
    el.scrollTop = top;
  } else drawDungeonForm();
  drawInspector();
  $<HTMLButtonElement>("testplay").textContent = view === "level" && selected ? `Test play from ${selected[0]},${selected[1]}` : view === "world" && selectedHex(ctx) ? `Test play from hex ${selectedHex(ctx)}` : "Test play from town";
}

function drawTree() {
  const p = payloadOf(doc());
  const item = (label: string, active: boolean, onclick: () => void, cls = "") => h("button", { type: "button", class: `tree-item ${cls}${active ? " active" : ""}`, textContent: label, onclick });
  $("tree").replaceChildren(
    item("Adventure settings", view === "settings", () => show("settings")),
    item("World map", view === "world", () => show("world")),
    item(p.setting && p.setting.towns.length > 1 ? `Towns (${p.setting.towns.length})` : "Town", view === "town", () => show("town")),
    item(`Events & people (${bx().events?.length ?? 0})`, view === "events", () => show("events")),
    item(`Quests & triggers (${p.quests.length + p.triggers.length})`, view === "quests", () => show("quests")),
    item("Databases", view === "databases", () => show("databases")),
    item(`Art${bx().svgs ? ` (${Object.keys(bx().svgs!).length})` : ""}`, view === "art", () => show("art")),
    ...p.dungeons.map((d) =>
      h(
        "div",
        { class: "tree-dungeon" },
        item(d.name || d.id, view === "dungeon" && cur.dungeon === d.id, () => {
          cur = { dungeon: d.id, level: d.levels[0]!.number };
          view = "dungeon";
          render();
        }, "dungeon"),
        ...d.levels.map((l) =>
          item(`${l.number}. ${l.name || `Level ${l.number}`}`, view === "level" && cur.dungeon === d.id && cur.level === l.number, () => {
            cur = { dungeon: d.id, level: l.number };
            view = "level";
            selected = null;
            selectedWall = null;
            paintArea = null;
            render();
          }, "level"),
        ),
        button("+ Level", () =>
          change(() => {
            const l = addLevel(d);
            cur = { dungeon: d.id, level: l.number };
            view = "level";
            selected = null;
            selectedWall = null;
          }), "quiet small add"),
      ),
    ),
    button("+ Dungeon", () =>
      change(() => {
        const d = addDungeon(doc(), "New dungeon");
        cur = { dungeon: d.id, level: 1 };
        view = "dungeon";
      }), "quiet small add"),
  );
}

function drawTools() {
  $("tools").replaceChildren(
    ...TOOLS.map((t) =>
      h("button", {
        type: "button",
        class: `tool${tool === t.id ? " active" : ""}`,
        title: `${t.tip} (${t.key.toUpperCase()})`,
        textContent: t.label,
        onclick: () => setTool(t.id),
      }),
    ),
  );
}

function setTool(t: Tool) {
  tool = t;
  drawTools();
  const tip = TOOLS.find((x) => x.id === t)?.tip ?? "";
  status(t === "paint" && !paintArea ? "Pick an area first: select a cell in one, or make a room." : tip);
}

// ---- The map ---------------------------------------------------------------------------------

let hover: Hit | null = null;
let drag: { from: Cell; to: Cell } | null = null;
/** A drag in progress. An edge tool's stroke that starts on an edge traces edges under the pointer
 * (drawing a wall along a grid line); one that starts mid-cell paints the edges between the cells it
 * crosses (cutting a passage). */
let stroke: { last: Cell | null; lastSide: Dir | null; trace: "h" | "v" | null; before: string } | null = null;

function drawMap() {
  if (!project || view !== "level") return;
  const l = level();
  const svg = $("map") as unknown as SVGSVGElement;
  const pad = 0.3;
  svg.setAttribute("viewBox", `${-pad} ${-pad} ${l.width + pad * 2} ${l.height + pad * 2}`);
  svg.style.aspectRatio = `${l.width + pad * 2} / ${l.height + pad * 2}`;
  const wall = wallSelected(l);
  draw3d(l);
  if (mapView === "iso") drawLevelIso(l);
  const cam = view3d?.pose;
  svg.innerHTML = drawLevel(l, { camera: cam ? [cam.x, cam.y, cam.facing] : null, selected, door: doorSelected(l)?.key, wall: wall ? [wall.x, wall.y, wall.dir] : null, fixtures: dressingOf(l)?.fixtures, area: paintArea, drag, hover, flagged: flaggedCells(), events: eventCells(ctx, dungeon().id, l.number) });
}

/** The whole level in iso, in place of the map. A click on a square selects its cell. */
function drawLevelIso(l: LevelSpec) {
  if (!levelIso) {
    levelIso = new LevelIso(([x, y]) => {
      const lv = level();
      if (x < 0 || y < 0 || x >= lv.width || y >= lv.height) return;
      selected = [x, y];
      selectedWall = null;
      selectedDoor = null;
      render();
    });
    $("iso-wrap").replaceChildren(levelIso.el);
  }
  const pieces = l.areas.flatMap((a) => {
    const piece = bx()?.set_pieces?.[`${dungeon().id}:${l.number}:${a.id}`];
    return piece ? [{ cells: a.cells, piece, areaId: a.id }] : [];
  });
  levelIso.show(`${project!.id}:${levelKey(l)}`, l, dressingOf(l), wallsetOfLevel(l), selected, pieces);
}

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mapview]"))
  b.addEventListener("click", () => {
    mapView = b.dataset.mapview === "iso" ? "iso" : "map";
    localStorage.setItem("bx.editor.mapview", mapView);
    render();
  });

// ---- The 3D view ---------------------------------------------------------------------------------

/** Show the level in the 3D view, keeping the camera where it is while the level stays the same. */
function draw3d(l: LevelSpec) {
  if (!view3d) {
    view3d = new EditorView($("view3d-screen"), () => {
      // The camera moved: move its marker on the map.
      if (view === "level") drawMap();
    });
  }
  const d = dressingOf(l);
  view3d.show(project!.id, levelKey(l), l, d, d?.wallset, levelSetPieces(l, dungeon().id, bx()));
}

const WALK_KEYS: Record<string, Action> = {
  w: "forward", arrowup: "forward", s: "back", arrowdown: "back",
  a: "left", arrowleft: "left", d: "right", arrowright: "right", x: "around",
};

const WASD: Record<string, Action> = { w: "forward", a: "left", s: "back", d: "right" };

function walk(a: Action) {
  view3d?.act(a);
}

/** Put the camera on the selected cell, keeping the way it faces. */
function cameraToSelected() {
  if (!view3d || !selected) return;
  view3d.goTo(selected[0], selected[1], view3d.pose?.facing ?? "north");
  drawMap();
}

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-walk]")) {
  b.addEventListener("click", () => walk(b.dataset.walk as Action));
}
$("view3d-here").addEventListener("click", cameraToSelected);
// The editor saves as it goes, so leaving for the title screen loses nothing.
$("to-title").addEventListener("click", () => location.assign("../"));
$("view3d-screen").addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const a = WALK_KEYS[e.key.toLowerCase()];
  if (a) walk(a);
  else if (e.key.toLowerCase() === "g") cameraToSelected();
  else return;
  // Walking keys stay with the view: they don't pick map tools or move the selection.
  e.preventDefault();
  e.stopPropagation();
});
// A click in the view selects what it lands on: a wall, a door, or a cell of floor.
$("view3d-screen").addEventListener("pointerdown", (e) => {
  $("view3d-screen").focus();
  if (e.button !== 0 || !view3d) return;
  const p = view3d.pick(e.clientX, e.clientY);
  if (!p) return;
  if (p.what === "wall") {
    pickWall(p.x, p.y, p.dir);
    return;
  }
  selected = [p.x, p.y];
  selectedWall = null;
  selectedDoor = p.what === "door" ? { key: edgeKey(p.x, p.y, p.dir), cell: [p.x, p.y] } : null;
  render();
});

function pointAt(e: PointerEvent): Hit | null {
  const svg = $("map") as unknown as SVGSVGElement;
  const m = svg.getScreenCTM();
  if (!m) return null;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return hitAt(level(), p.x, p.y, 0.22, stroke?.trace ?? undefined);
}

/** Start a drag stroke: every change until the pointer lifts is one undo step. */
function beginStroke(trace: "h" | "v" | null = null) {
  stroke = { last: null, lastSide: null, trace, before: snapshot() };
}

function endStroke() {
  if (!stroke) return;
  const before = stroke.before;
  stroke = null;
  if (snapshot() !== before) {
    undo.push(before);
    redo.length = 0;
    changed("all");
  }
}

/** Apply the current tool at a hit, inside a stroke (no undo step of its own). */
function applyAt(hit: Hit, e: PointerEvent, first: boolean) {
  const l = level();
  const [x, y] = hit.cell;
  const last = stroke?.last ?? null;
  const paint = EDGE_TOOLS[tool];
  if (paint) {
    if (first || stroke?.trace) {
      if (hit.side) paintEdge(l, x, y, hit.side, paint);
    } else if (last && (last[0] !== x || last[1] !== y)) {
      const side = sharedSide(last, hit.cell);
      if (side) paintEdge(l, last[0], last[1], side, paint);
    }
  } else if (tool === "paint") {
    if (e.shiftKey) unassign(l, x, y);
    else if (paintArea) assign(l, paintArea, x, y);
  } else if (tool === "rock") {
    unassign(l, x, y);
    fill(l, x, y);
    if (l.entrance && l.entrance[0] === x && l.entrance[1] === y && l.number !== 1) l.entrance = null;
  }
  if (stroke) {
    stroke.last = hit.cell;
    stroke.lastSide = hit.side;
  }
  drawMap();
}

const svgEl = () => $("map") as unknown as SVGSVGElement;

svgEl().addEventListener("pointerdown", (e) => {
  if (!project || e.button !== 0) return;
  const hit = pointAt(e);
  if (!hit) return;
  svgEl().setPointerCapture(e.pointerId);
  const l = level();
  const [x, y] = hit.cell;
  const door = hit.side ? edgeAt(l, x, y, hit.side) : null;
  switch (tool) {
    case "select":
    {
      // Near a wall: pick the wall alone. Anywhere else in the cell: pick the cell.
      const wall = hit.side ? wallSideAt(l, x, y, hit.side) : null;
      if (wall) {
        pickWall(wall.x, wall.y, wall.dir);
        return;
      }
      selected = hit.cell;
      selectedWall = null;
      selectedDoor = door?.edge?.kind === "door" ? { key: door.key, cell: hit.cell } : null;
      paintArea = areaAt(l, x, y)?.id ?? paintArea;
      render();
      return;
    }
    case "door": {
      if (!door) return;
      const [nx, ny] = { north: [x, y - 1], south: [x, y + 1], west: [x - 1, y], east: [x + 1, y] }[hit.side!];
      if (door.edge?.kind !== "door" && !isFloor(l, x, y) && !isFloor(l, nx!, ny!)) {
        status("A door goes on an edge of a room or passage, not in solid rock.");
        return;
      }
      change(() => {
        if (door.edge?.kind !== "door") paintEdge(l, x, y, hit.side!, "door");
        selected = hit.cell;
        selectedDoor = { key: door.key, cell: hit.cell };
      });
      return;
    }
    case "room":
      drag = { from: hit.cell, to: hit.cell };
      drawMap();
      return;
    case "entrance":
      change(() => {
        l.entrance = [x, y];
        selected = hit.cell;
      });
      return;
    case "stairs":
      change(() => stairsAt(x, y));
      return;
    case "feature":
      change(() => {
        addFeature(l, x, y, "custom");
        selected = hit.cell;
        tool = "select";
      });
      return;
    default:
      beginStroke(EDGE_TOOLS[tool] && hit.side ? (hit.side === "north" || hit.side === "south" ? "h" : "v") : null);
      applyAt(hit, e, true);
  }
});

svgEl().addEventListener("pointermove", (e) => {
  if (!project) return;
  const hit = pointAt(e);
  // Edge tools and the door tool show the edge under the pointer; the select tool shows a door's.
  const onDoor = !!hit?.side && edgeAt(level(), hit.cell[0], hit.cell[1], hit.side)?.edge?.kind === "door";
  const onWall = !!hit?.side && !!wallSideAt(level(), hit.cell[0], hit.cell[1], hit.side);
  const edgeTool = !!EDGE_TOOLS[tool] || tool === "door" || (tool === "select" && (onDoor || onWall));
  const shown = hit && (edgeTool ? hit : { cell: hit.cell, side: null });
  if (JSON.stringify(shown) !== JSON.stringify(hover)) {
    hover = shown;
    if (!stroke && !drag) drawMap();
  }
  if (!hit) return;
  if (drag) {
    if (drag.to[0] !== hit.cell[0] || drag.to[1] !== hit.cell[1]) {
      drag.to = hit.cell;
      drawMap();
    }
  } else if (stroke && (stroke.last?.[0] !== hit.cell[0] || stroke.last?.[1] !== hit.cell[1] || (stroke.trace && stroke.lastSide !== hit.side))) applyAt(hit, e, false);
});

function pointerUp() {
  if (drag) {
    const cells = rectCells(drag.from, drag.to);
    drag = null;
    change(() => {
      const l = level();
      const a = newArea(l, `Room ${l.areas.length + 1}`, cells);
      paintArea = a.id;
      selected = cells[0]!;
    });
    return;
  }
  endStroke();
}
svgEl().addEventListener("pointerup", pointerUp);
svgEl().addEventListener("pointercancel", pointerUp);
svgEl().addEventListener("pointerleave", () => {
  hover = null;
  if (!stroke && !drag) drawMap();
});

/** Stairs from this cell to the next level down, made if there isn't one. */
function stairsAt(x: number, y: number) {
  const d = dungeon();
  const l = level();
  if (transitionsAt(l, x, y).length) throw new Error("There are stairs here already: select the cell to change them.");
  let below = d.levels.find((z) => z.number === l.number + 1);
  if (!below) below = addLevel(d, l.width, l.height);
  const tx = Math.min(x, below.width - 1);
  const ty = Math.min(y, below.height - 1);
  addStairs(d, l.number, x, y, below.number, tx, ty);
  selected = [x, y];
  status(`Stairs down to level ${below.number} at ${tx},${ty}, and back up.`, "ok");
}

// ---- Keyboard --------------------------------------------------------------------------------

document.addEventListener("keydown", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("input, textarea, select, dialog")) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) restore(redo, undo);
    else restore(undo, redo);
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && view === "world" && worldKey(e.key.toLowerCase())) return e.preventDefault();
  if (e.metaKey || e.ctrlKey || e.altKey || view !== "level") return;
  // W A S D walk the 3D view from anywhere on the map page; G brings the camera to the selected cell.
  const k = e.key.toLowerCase();
  if (k in WASD) {
    walk(WASD[k]!);
    e.preventDefault();
    return;
  }
  if (k === "g") {
    cameraToSelected();
    e.preventDefault();
    return;
  }
  const found = TOOLS.find((x) => x.key === e.key.toLowerCase());
  if (found) {
    setTool(found.id);
    e.preventDefault();
    return;
  }
  if (selected && e.key.startsWith("Arrow")) {
    const l = level();
    const [dx, dy] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key] ?? [0, 0];
    selected = [Math.max(0, Math.min(l.width - 1, selected[0] + dx!)), Math.max(0, Math.min(l.height - 1, selected[1] + dy!))];
    render();
    e.preventDefault();
  }
});

// ---- Inspector -------------------------------------------------------------------------------

function drawInspector() {
  const el = $("inspector");
  // The level's own settings sit in the left column, under the tree.
  const box = $("level-box");
  box.hidden = view !== "level";
  if (view === "level") box.replaceChildren(levelPanel(level()));
  else box.replaceChildren();
  if (view !== "level") {
    const notes: Partial<Record<View, string>> = {
      settings: "Settings for the whole adventure and its presentation.",
      town: "The town's services, temple prices, Hiring Hall, travel and tavern rumours.",
      events: "BX events: text, pictures, dialog and choices. Steps are nodes; choices and rolls branch. Fold a node with ▾.",
      quests: "osrlib's own triggers and quests, run by the rules engine. They travel with the adventure to osr-editor and bxapi.",
      databases: "Built-in monsters, equipment, spells and magic items, and this adventure's custom ones.",
      art: "BX's drawings, your imported SVGs, and how this module draws its monsters, items and areas.",
    };
    el.replaceChildren(h("p", { class: "dim", textContent: notes[view] ?? "Pick a level to edit its map." }));
    return;
  }
  const l = level();
  const wall = wallSelected(l);
  if (wall) {
    el.replaceChildren(wallPanel(l, wall.x, wall.y, wall.dir));
    return;
  }
  el.replaceChildren(...(selected ? cellPanels(l, selected) : [h("p", { class: "dim", textContent: "Select a cell (V) to key it: its area, encounter, trap, treasure, features, doors and stairs." })]));
}

/** A wall the party could face from this cell: the cell is floor and the side isn't open or a door. */
function isWallSide(l: LevelSpec, x: number, y: number, dir: Dir): boolean {
  if (!isFloor(l, x, y)) return false;
  const at = edgeAt(l, x, y, dir);
  return !at || !at.edge;
}

/**
 * The wall side for a click near side `dir` of cell (x, y): that side if the cell is floor, else
 * the same wall seen from the floor cell beyond it. Null if it isn't a wall either way.
 */
function wallSideAt(l: LevelSpec, x: number, y: number, dir: Dir): { x: number; y: number; dir: Dir } | null {
  if (isWallSide(l, x, y, dir)) return { x, y, dir };
  const [nx, ny] = { north: [x, y - 1], south: [x, y + 1], west: [x - 1, y], east: [x + 1, y] }[dir] as [number, number];
  const back = ({ north: "south", south: "north", west: "east", east: "west" } as const)[dir];
  if (nx < 0 || ny < 0 || nx >= l.width || ny >= l.height) return null;
  return isWallSide(l, nx, ny, back) ? { x: nx, y: ny, dir: back } : null;
}

/** Select a wall side on its own: the cell is no longer selected. */
function pickWall(x: number, y: number, dir: Dir) {
  selected = null;
  selectedDoor = null;
  selectedWall = { cell: [x, y], dir };
  render();
}

/** The selected wall side, while nothing else is selected and it's still a wall. */
function wallSelected(l: LevelSpec): { x: number; y: number; dir: Dir } | null {
  if (!selectedWall || selected) return null;
  const [x, y] = selectedWall.cell;
  return isWallSide(l, x, y, selectedWall.dir) ? { x, y, dir: selectedWall.dir } : null;
}

function doorSelected(l: LevelSpec): { key: string; door: DoorSpec } | null {
  if (!selectedDoor || !selected || selected[0] !== selectedDoor.cell[0] || selected[1] !== selectedDoor.cell[1]) return null;
  const e = l.edges[selectedDoor.key];
  return e?.kind === "door" && e.door ? { key: selectedDoor.key, door: e.door } : null;
}

function cellPanels(l: LevelSpec, [x, y]: Cell): HTMLElement[] {
  const out: HTMLElement[] = [];
  const picked = doorSelected(l);
  const a = areaAt(l, x, y);
  const floor = isFloor(l, x, y);
  out.push(
    h(
      "div",
      { class: "ed-cellhead" },
      h("h3", { textContent: `Cell ${x},${y}` }),
      h("span", { class: "dim", textContent: a ? `in ${a.name || a.id}` : floor ? "passage" : "solid rock" }),
    ),
  );
  const isEntrance = !!l.entrance && l.entrance[0] === x && l.entrance[1] === y;
  out.push(
    row(
      isEntrance ? h("span", { class: "tag", textContent: "Entrance" }) : button("Make the entrance", () => change(() => void (l.entrance = [x, y]))),
      a ? null : button("Make a room here", () => change(() => void (paintArea = newArea(l, `Room ${l.areas.length + 1}`, [[x, y]]).id))),
      l.areas.length && !a ? select<string>([["", "Add to area…"], ...l.areas.map((z) => [z.id, z.name || z.id] as [string, string])], "", (id) => change(() => void (id && (assign(l, id, x, y), (paintArea = id))))) : null,
      button("Add feature", () => change(() => void addFeature(l, x, y, "custom"))),
      button("Add treasure", () => change(() => void addFeature(l, x, y, "treasure_cache"))),
      transitionsAt(l, x, y).length ? null : button("Add stairs", () => change(() => stairsAt(x, y))),
    ),
  );
  out.push(cellEventsPanel(ctx, dungeon().id, l.number, x, y, () => show("events")));
  if (a) out.push(areaPanel(l, a));
  for (const f of featuresAt(l, x, y)) out.push(featurePanel(l, f));
  for (const t of transitionsAt(l, x, y)) out.push(transitionPanel(l, t));
  const doors: HTMLElement[] = [];
  for (const dir of ["north", "east", "south", "west"] as Dir[]) {
    const at = edgeAt(l, x, y, dir);
    if (at?.edge?.kind !== "door" || !at.edge.door) continue;
    // The door picked on the map comes first, open; the cell's other doors follow, folded.
    if (at.key === picked?.key) doors.unshift(doorPanel(l, at.key, dir, at.edge.door, true));
    else doors.push(doorPanel(l, at.key, dir, at.edge.door, false));
  }
  return picked ? [...doors, ...out] : [...out, ...doors];
}

function areaPanel(l: LevelSpec, a: AreaSpec): HTMLElement {
  return section(
    `Area: ${a.name || a.id}`,
    true,
    field("Name", text(a.name, (v) => change(() => void (a.name = v)))),
    field("Read-aloud text", area(a.description, (v) => change(() => void (a.description = v), "map"))),
    descriptionVariants(ctx, a),
    field("Referee notes", area(a.referee_notes, (v) => change(() => void (a.referee_notes = v), "map"), 2)),
    h("p", { class: "dim small", textContent: `id ${a.id} · ${a.cells.length} cell${a.cells.length === 1 ? "" : "s"}` }),
    row(
      button(paintArea === a.id && tool === "paint" ? "Painting this area" : "Paint cells into it", () => {
        paintArea = a.id;
        setTool("paint");
        drawMap();
      }),
      button("Delete area", () => change(() => removeArea(l, a.id)), "quiet small danger"),
    ),
    areaArtPicker(ctx, dungeon().id, l.number, a.id),
    encounterPanel(a),
    a.encounter ? setPiecePanel(l, a) : null,
    trapPanel(a.trap, (t) => change(() => void (a.trap = t)), "room"),
    treasurePanel(a),
  );
}

const STANCES = ["", "attacks", "hostile", "uncertain", "indifferent", "friendly"] as const;

function encounterPanel(a: AreaSpec): HTMLElement {
  const e = a.encounter;
  if (!e) {
    return section("Encounter", false, button("Add an encounter", () => change(() => void (a.encounter = blankEncounter()))));
  }
  const monsterOptions = (): [string, string][] => [...payloadOf(doc()).monsters.map((m) => [m.id, `${m.name} (this adventure)`] as [string, string]), ...monsters.map((m) => [m.id, m.name] as [string, string])];
  return section(
    "Encounter",
    true,
    ...e.monsters.map((m, i) =>
      row(
        select<string>(monsterOptions(), m.template_id, (v) => change(() => void (m.template_id = v))),
        text(m.count_fixed !== null ? String(m.count_fixed) : (m.count_dice ?? "1"), (v) =>
          change(() => {
            const n = v.trim();
            if (/^\d+$/.test(n)) {
              m.count_fixed = Number(n);
              m.count_dice = null;
            } else {
              m.count_dice = n || "1d4";
              m.count_fixed = null;
            }
            m.hit_points = null;
          }), "count, e.g. 2 or 1d6"),
        e.monsters.length > 1 ? button("✕", () => change(() => void e.monsters.splice(i, 1)), "quiet small") : null,
      ),
    ),
    button("+ Monster", () => change(() => void e.monsters.push({ template_id: monsters[0]?.id ?? "giant_rat", count_dice: "1d4", count_fixed: null, hit_points: null, leader_line: null }))),
    field("Reaction", select<string>(STANCES.map((s) => [s, s || "rolled"] as [string, string]), e.stance ?? "", (v) => change(() => void (e.stance = (v || null) as KeyedEncounter["stance"])))),
    row(
      check("Aware of the party", e.aware, (v) => change(() => void (e.aware = v))),
      check("Party aware of them", e.party_aware, (v) => change(() => void (e.party_aware = v))),
      check("Reaction fixed", e.stance_fixed, (v) => change(() => void (e.stance_fixed = v))),
    ),
    row(check("In their lair", e.in_lair, (v) => change(() => void (e.in_lair = v))), check("Hoard", e.hoard, (v) => change(() => void (e.hoard = v))), check("Carried treasure", e.carried_treasure, (v) => change(() => void (e.carried_treasure = v)))),
    field("Distance (feet)", num(e.distance_feet, (v) => change(() => void (e.distance_feet = v)), { min: 0, max: 300, step: 10, blank: true }), "Blank: rolled."),
    button("Remove encounter", () => change(() => void (a.encounter = null)), "quiet small danger"),
  );
}

/**
 * A hand-made battlefield for the area's encounter (module/setpiece.ts), drawn as text: used instead
 * of the field osrlib builds from the map, when battles are on the grid.
 */
function setPiecePanel(l: LevelSpec, a: AreaSpec): HTMLElement {
  const key = `${dungeon().id}:${l.number}:${a.id}`;
  const sp = bx()?.set_pieces?.[key];
  const store = (rows: string[] | null) =>
    change(() => {
      const b = bx()!;
      b.set_pieces ??= {};
      if (rows) b.set_pieces[key] = { ...b.set_pieces[key], rows };
      else delete b.set_pieces[key];
      if (!Object.keys(b.set_pieces).length) delete b.set_pieces;
    });
  if (!sp) {
    return section(
      "Set piece",
      false,
      h("p", { class: "dim small", textContent: "Fight this encounter on a battlefield of your own, such as a boss's hall or an arena, instead of the one built from the map." }),
      button("Draw a set piece from this room", () => store(setPieceFromCells(a.cells).rows)),
    );
  }
  const problems = setPieceProblems(sp);
  const legend = Object.entries(ROOM_LEGEND)
    .map(([c, d]) => `${c} ${d.name}`)
    .join(" · ");
  const editor = area(sp.rows.join("\n"), (v) => store(v.split("\n").map((r) => r.replace(/\s+$/, "")).filter((r) => r.length)), Math.min(24, sp.rows.length + 1));
  editor.classList.add("mono");
  editor.spellcheck = false;
  return section(
    "Set piece",
    true,
    h("p", { class: "dim small", textContent: "One character per 5-foot square: a 10-foot cell is two by two." }),
    editor,
    h("p", { class: "dim small", textContent: legend }),
    problems.length ? h("ul", { class: "bad small" }, ...problems.map((p) => h("li", { textContent: p }))) : setPiecePreview(sp),
    problems.length ? null : setPieceIsoPreview(sp, wallsetOfLevel(l), monsterFamilies(a.encounter?.monsters ?? [], familyOf), key),
    row(button("Start again from the room", () => confirm("Replace this set piece with one drawn from the room?") && store(setPieceFromCells(a.cells).rows), "quiet small"), button("Remove set piece", () => store(null), "quiet small danger")),
  );
}

/**
 * How a monster is drawn: a monster of the module's own by its art choice, or the family of the
 * engine's monster it was copied from; an engine monster by its own id.
 */
function familyOf(id: string): string {
  if (bx()?.art?.monsters?.[id]) return id;
  const own = payloadOf(doc()).monsters.find((m) => m.id === id) as { family_id?: string | null } | undefined;
  return own?.family_id ?? id;
}

/** A small top-down picture of a set piece, to check it at a glance. */
function setPiecePreview(sp: SetPiece): HTMLElement {
  const c = compileSetPiece(sp);
  const S = 8;
  const { width: w, height: hgt } = c.battlefield;
  const fill: Record<string, string> = { "#": "#0d0c14", P: "#8a8299", A: "#b08a3e", B: "#ff8a3d", S: "#6c6478", "@": "#5b9bd5", M: "#d55b5b", ">": "#5bd58a", ",": "#3a3646", "~": "#3a3646", "%": "#3a3646" };
  let m = "";
  sp.rows.forEach((r, y) => [...r].forEach((ch, x) => (m += `<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}" fill="${fill[ch] ?? "#2a2733"}"/>`)));
  const box = h("div", { class: "setpiece-preview", title: `${w} × ${hgt} squares (${w * 5}' × ${hgt * 5}'): blue the party, red the monsters, green the ways out` });
  box.innerHTML = `<svg viewBox="0 0 ${w * S} ${hgt * S}" width="${Math.min(260, w * S)}">${m}</svg>`;
  return box;
}

function blankEncounter(): KeyedEncounter {
  return {
    monsters: [{ template_id: monsters.find((m) => m.id === "giant_rat")?.id ?? monsters[0]?.id ?? "giant_rat", count_dice: "1d4", count_fixed: null, hit_points: null, leader_line: null }],
    description: "",
    description_when: [],
    alignment: null,
    aware: false,
    stance: null,
    hoard: false,
    carried_treasure: false,
    requires: null,
    party_aware: false,
    stance_fixed: false,
    distance_feet: null,
    in_lair: false,
  };
}

const SAVES = ["", "death", "wands", "paralysis", "breath", "spells"] as const;

function trapPanel(trap: TrapSpec | null, set: (t: TrapSpec | null) => void, kind: TrapSpec["kind"]): HTMLElement {
  if (!trap) {
    return section("Trap", false, button("Add a trap", () => set({ kind, trigger: kind === "room" ? "enter" : "open", effect: { damage_dice: "1d6", volley_dice: null, save: null, kills: false, poison: false, condition: null, condition_duration_dice: null, condition_duration_amount: null, condition_duration_unit: null, fall_feet: null, transition: null, modifier: null, manual: null }, affects: "triggerer", chance_in_six: 2, resets: false, sprung_text: "", found_text: "" })));
  }
  const t = trap;
  const ef = t.effect;
  const upd = (fn: () => void) => {
    fn();
    set(t);
  };
  return section(
    "Trap",
    true,
    row(
      field("Springs on", select<TrapSpec["trigger"]>(kind === "room" ? ["enter", "leave"] : ["open"], t.trigger, (v) => upd(() => void (t.trigger = v)))),
      field("Affects", select<TrapSpec["affects"]>([["triggerer", "who sets it off"], ["party", "the party"]], t.affects, (v) => upd(() => void (t.affects = v)))),
    ),
    row(field("Chance in six", num(t.chance_in_six, (v) => upd(() => void (t.chance_in_six = v ?? 2)), { min: 1, max: 6 })), check("Resets", t.resets, (v) => upd(() => void (t.resets = v)))),
    row(field("Damage", text(ef.damage_dice ?? "", (v) => upd(() => void (ef.damage_dice = v.trim() || null)), "e.g. 1d6")), field("Fall (feet)", num(ef.fall_feet, (v) => upd(() => void (ef.fall_feet = v)), { min: 0, max: 200, step: 10, blank: true }))),
    row(
      field("Save", select<string>(SAVES.map((s) => [s, s || "none"] as [string, string]), ef.save?.category ?? "", (v) => upd(() => void (ef.save = v ? { category: v as NonNullable<typeof ef.save>["category"], modifier: ef.save?.modifier ?? 0, on_save: ef.save?.on_save ?? "negates" } : null)))),
      ef.save ? field("On a save", select<"negates" | "half">(["negates", "half"], ef.save.on_save, (v) => upd(() => void (ef.save!.on_save = v)))) : null,
    ),
    row(check("Poison", ef.poison, (v) => upd(() => void (ef.poison = v))), check("Kills", ef.kills, (v) => upd(() => void (ef.kills = v)))),
    button("Remove trap", () => set(null), "quiet small danger"),
  );
}

function treasurePanel(a: AreaSpec): HTMLElement {
  const t = a.treasure;
  return section(
    "Treasure type",
    !!t,
    field("Letters", text(t?.letters.join(", ") ?? "", (v) =>
      change(() => {
        const letters = v.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
        a.treasure = letters.length ? { letters, unguarded: t?.unguarded ?? false } : null;
      }), "e.g. C or A, J"), "Rolled from the treasure tables when the game starts. Blank: none."),
    t ? check("Unguarded treasure", t.unguarded, (v) => change(() => void (t.unguarded = v))) : null,
  );
}

const COINS = ["pp", "gp", "ep", "sp", "cp"] as const;

function featurePanel(l: LevelSpec, f: FeatureSpec): HTMLElement {
  const itemOptions = (): [string, string][] => [["", "Add an item…"], ...payloadOf(doc()).items.map((i) => [i.id, `${i.name} (this adventure)`] as [string, string]), ...equipment.map((i) => [i.id, i.name] as [string, string])];
  const nameOf = (id: string) => payloadOf(doc()).items.find((i) => i.id === id)?.name ?? equipment.find((i) => i.id === id)?.name ?? id;
  return section(
    `${f.kind === "treasure_cache" ? "Treasure" : "Feature"}: ${f.id}`,
    true,
    field("Kind", select<FeatureSpec["kind"]>([["custom", "Feature"], ["treasure_cache", "Treasure cache"], ["construction_trick", "Trick or construction"]], f.kind, (v) =>
      change(() => {
        f.kind = v;
        setGuarded(f, null);
        // osrlib takes these only on the kind they belong to.
        if (v !== "custom") f.use = null;
        if (v !== "treasure_cache") f.description_emptied = "";
      }))),
    field("Description", area(f.description, (v) => change(() => void (f.description = v), "map"), 2)),
    descriptionVariants(ctx, f),
    f.kind === "treasure_cache" ? field("Once emptied", area(f.description_emptied ?? "", (v) => change(() => void (f.description_emptied = v), "map"), 2), "The description after the party has taken everything. Blank: the same as before.") : null,
    f.kind === "custom" ? usePanel(f) : null,
    field("Referee notes", area(f.referee_notes, (v) => change(() => void (f.referee_notes = v), "map"), 2)),
    row(
      check("Hidden", f.hidden, (v) => change(() => void (f.hidden = v)), "Found only by searching."),
      f.kind === "treasure_cache" ? check("Guarded", (f as { guarded?: boolean }).guarded ?? false, (v) => change(() => setGuarded(f, v ? true : null)), "Unticked: osrlib decides from the area's monsters.") : null,
    ),
    h("div", { class: "ed-coins" }, ...COINS.map((c) => field(c, num(f.coins[c], (v) => change(() => void (f.coins[c] = v ?? 0)), { min: 0, max: 1000000 })))),
    h("ul", { class: "ed-items" }, ...f.item_ids.map((id, i) => h("li", {}, h("span", { textContent: nameOf(id) }), button("✕", () => change(() => void f.item_ids.splice(i, 1)), "quiet small")))),
    select<string>(itemOptions(), "", (v) => change(() => void (v && f.item_ids.push(v)))),
    trapPanel(f.trap, (t) => change(() => void (f.trap = t)), "treasure"),
    button("Delete", () => change(() => removeFeature(l, f.id)), "quiet small danger"),
  );
}

/** What the party can do with a feature: a button's words, how long it takes, and what it needs. */
function usePanel(f: FeatureSpec): HTMLElement {
  const use = f.use ?? null;
  return h(
    "div",
    {},
    check("The party can use it", !!use, (v) => change(() => void (f.use = v ? { id: "use", label: "Pull the lever", requires: null, turns: 0, shown_when: [], price: null, narrative: null } : null)), "A lever, a bell, an altar. A trigger on “the party uses a feature” says what happens."),
    use
      ? h(
          "div",
          { class: "ed-pattern" },
          row(
            field("Button", text(use.label, (v) => change(() => void (use.label = v.trim() || "Use it")))),
            field("Turns it takes", num(use.turns, (v) => change(() => void (use.turns = v ?? 0)), { min: 0, max: 144 })),
          ),
          oneCondition(ctx, "Needs", use.requires?.condition ?? null, (c) => (use.requires = c ? { condition: c, conditions: [], narrative: use.requires?.narrative ?? null } : null)),
          use.requires
            ? field("If it doesn't hold, the players read", text(use.requires.narrative?.refusal ?? "", (v) => change(() => void (use.requires!.narrative = v ? { ...blankNarrative(), ...use.requires!.narrative, refusal: v } : null)), "Nothing happens."))
            : null,
        )
      : null,
  );
}

function transitionPanel(l: LevelSpec, t: TransitionSpec): HTMLElement {
  const p = payloadOf(doc());
  const target = p.dungeons.find((d) => d.id === t.to_dungeon_id);
  const tl = target?.levels.find((z) => z.number === t.to_level_number);
  return section(
    t.kind.replace("_", " "),
    true,
    field("Kind", select<TransitionSpec["kind"]>(["stairs_down", "stairs_up", "trapdoor", "chute", "passage"], t.kind, (v) => change(() => void (t.kind = v)))),
    row(
      field("To dungeon", select<string>(p.dungeons.map((d) => [d.id, d.name || d.id] as [string, string]), t.to_dungeon_id, (v) => change(() => void (t.to_dungeon_id = v)))),
      field("Level", select<string>((target?.levels ?? []).map((z) => [String(z.number), `${z.number}. ${z.name}`] as [string, string]), String(t.to_level_number), (v) => change(() => void (t.to_level_number = Number(v))))),
    ),
    row(
      field("x", num(t.to_position[0], (v) => change(() => void (t.to_position = [v ?? 0, t.to_position[1]])), { min: 0, max: (tl?.width ?? MAX_SIZE) - 1 })),
      field("y", num(t.to_position[1], (v) => change(() => void (t.to_position = [t.to_position[0], v ?? 0])), { min: 0, max: (tl?.height ?? MAX_SIZE) - 1 })),
      field("Facing", select<TransitionSpec["to_facing"]>(["north", "east", "south", "west"], t.to_facing, (v) => change(() => void (t.to_facing = v)))),
    ),
    check("Hidden", t.hidden, (v) => change(() => void (t.hidden = v)), "Found only by searching."),
    row(
      button("Go to the other end", () => {
        cur = { dungeon: t.to_dungeon_id, level: t.to_level_number };
        selected = [t.to_position[0], t.to_position[1]];
        render();
      }),
      button("Delete", () => change(() => void (l.transitions = l.transitions.filter((z) => z !== t))), "quiet small danger"),
    ),
  );
}

// ---- Walls: looks, fixtures and what they do ---------------------------------------------------

const levelKey = (l: LevelSpec) => `${dungeon().id}:${l.number}`;

function dressingOf(l: LevelSpec): LevelDressing | undefined {
  return bx().levels?.[levelKey(l)];
}

/** Change one entry of the level's dressing (walls, doors or fixtures), dropping what becomes empty. */
function dress(l: LevelSpec, what: "walls" | "doors" | "fixtures", key: string, value: string) {
  const levels = (bx().levels ??= {});
  const d = (levels[levelKey(l)] ??= {});
  const map = (d[what] ??= {});
  if (value) map[key] = value;
  else delete map[key];
  if (!Object.keys(map).length) delete d[what];
  if (!Object.keys(d).length) delete levels[levelKey(l)];
}

/** The wallset this level is drawn with. */
function wallsetOfLevel(l: LevelSpec) {
  return wallsetForLevel(l.light, l.number, dressingOf(l)?.wallset);
}

/** Wall buttons (BX action events) on this side of a wall. */
function wallEvents(l: LevelSpec, side: string): BxEvent[] {
  return (bx().events ?? []).filter((e) => e.trigger.on === "action" && e.trigger.where !== "town" && "wall" in e.trigger.where && e.trigger.where.dungeon === dungeon().id && e.trigger.where.level === l.number && e.trigger.where.wall === side);
}

function wallPanel(l: LevelSpec, x: number, y: number, dir: Dir): HTMLElement {
  const side = sideKey(x, y, dir);
  const { key: edge } = sideEdge(x, y, dir);
  const dressing = dressingOf(l);
  const ws = wallsetOfLevel(l);
  const looks = WALL_LOOKS[ws.id] ?? [];
  const random = wallLookOf(ws.id, levelKey(l), edge);
  const chosen = dressing?.walls?.[edge] ?? "";
  const fixture = dressing?.fixtures?.[side] ?? "";
  const fixtureName = (fixtureOf(fixture)?.name ?? "wall").toLowerCase();
  const events = wallEvents(l, side);
  const where = { dungeon: dungeon().id, level: l.number, wall: side };
  const addWallEvent = (e: Omit<BxEvent, "id">, withFixture: string) =>
    change(() => {
      const b = bx();
      b.events ??= [];
      b.events.push({ id: freshId("wall", b.events.map((z) => z.id)), ...e });
      if (!fixture) dress(l, "fixtures", side, withFixture);
    });
  const itemName = (id: string) => payloadOf(doc()).items.find((i) => i.id === id)?.name ?? equipment.find((i) => i.id === id)?.name ?? id;
  return section(
    `Wall: ${dir} side of ${x},${y}`,
    true,
    row(
      button(`Select cell ${x},${y}`, () => {
        selected = [x, y];
        selectedWall = null;
        render();
      }, "quiet small"),
      button("Look at it in 3D", () => {
        view3d?.goTo(x, y, dir);
        drawMap();
      }, "quiet small"),
    ),
    looks.length
      ? field(
          "Look",
          select<string>([["", `Random: ${random?.name ?? "—"}`], ...looks.map((w) => [w.id, w.name] as [string, string])], chosen, (v) => change(() => dress(l, "walls", edge, v), "all")),
          `${(looks.find((w) => w.id === chosen) ?? random)?.about ?? ""} Both sides of the wall share its look.`,
        )
      : h("p", { class: "dim", textContent: `The ${ws.name} wallset has one wall look so far; only Grey stone has a choice of looks.` }),
    field(
      "Fixture",
      select<string>([["", "None"], ...FIXTURES.map((f) => [f.id, f.name] as [string, string])], fixture, (v) => change(() => dress(l, "fixtures", side, v), "all")),
      fixture ? fixtureOf(fixture)?.about : "Something set on this side of the wall: an alcove, a sconce, a lever…",
    ),
    h("h4", { textContent: "What it does" }),
    events.length
      ? h(
          "ul",
          { class: "ed-items" },
          ...events.map((e) =>
            h(
              "li",
              {},
              h("span", { textContent: `“${(e.trigger as { label: string }).label}”${e.name ? ` · ${e.name}` : ""}` }),
              button("Edit", () => {
                openEvent(e.id);
                show("events");
              }, "quiet small"),
            ),
          ),
        )
      : h("p", { class: "dim", textContent: "Nothing yet. A switch or a hidden item adds a button the party sees when it faces this wall; edit it like any event." }),
    row(
      button("+ Switch", () => {
        const flag = switchFlag(dungeon().id, l.number, side);
        const verb = fixture === "button" ? "Press the stone" : "Pull the lever";
        addWallEvent(
          {
            name: `Switch: ${dir} wall of ${x},${y}`,
            trigger: { on: "action", label: verb, where },
            repeatable: true,
            steps: [
              {
                do: "if",
                when: [{ flag, equals: true }],
                then: [{ do: "flag", key: flag, value: false }, { do: "text", text: "It moves back with a grinding clank." }],
                else: [{ do: "flag", key: flag, value: true }, { do: "text", text: "It gives with a grinding clank. Something shifts behind the wall." }],
              },
            ],
          },
          "lever",
        );
      }),
      select<string>(
        [["", "+ Hidden item…"], ...payloadOf(doc()).items.map((i) => [i.id, `${i.name} (this adventure)`] as [string, string]), ...equipment.map((i) => [i.id, i.name] as [string, string])],
        "",
        (id) =>
          id &&
          addWallEvent(
            {
              name: `Hidden item: ${itemName(id)}`,
              trigger: { on: "action", label: `Search the ${fixture ? fixtureName : "alcove"}`, where },
              steps: [
                { do: "text", text: `Tucked away in the ${fixture ? fixtureName : "alcove"}, you find ${itemName(id)}.` },
                { do: "referee", command: { command_type: "grant_item", character_id: "@first", item_id: id, quantity: 1, spell_ids: [] } },
              ],
            },
            "alcove",
          ),
      ),
    ),
  );
}

function doorPanel(l: LevelSpec, key: string, dir: Dir, d: DoorSpec, open: boolean): HTMLElement {
  const items = (): [string, string][] => [["", "No key: only a thief can pick it"], ...payloadOf(doc()).items.map((i) => [i.id, `${i.name} (this adventure)`] as [string, string]), ...equipment.map((i) => [i.id, i.name] as [string, string])];
  const type = doorType(d);
  return section(
    `Door, ${dir} side`,
    open,
    field("Type", select<DoorType>(DOOR_TYPES, type, (v) => change(() => setDoorType(l, key, v), "all"))),
    field(
      "Look",
      select<string>([["", `Random: ${doorLookOf(levelKey(l), key).name}`], ...DOOR_LOOKS.map((x) => [x.id, x.name] as [string, string])], dressingOf(l)?.doors?.[key] ?? "", (v) => change(() => dress(l, "doors", key, v))),
      "How it's drawn in the game. A secret door looks like the wall around it until it's found.",
    ),
    type === "locked"
      ? field("Key", select<string>(items(), d.key_item_id ?? "", (v) => change(() => setDoor(l, key, { key_item_id: v || null }))), "The item that unlocks it. A thief can still pick the lock.")
      : null,
    type === "magic"
      ? field("Caster level", num(d.wizard_lock_level, (v) => change(() => setDoor(l, key, { wizard_lock_level: Math.max(1, Math.min(36, v ?? DEFAULT_WIZARD_LOCK)) })), { min: 1, max: 36 }), "The level of the magic-user whose wizard lock holds it.")
      : null,
    check("Starts open", d.starts_open, (v) => change(() => setDoor(l, key, { starts_open: v }))),
    button("Make it a wall", () => change(() => void delete l.edges[key]), "quiet small danger"),
  );
}

// ---- Level panel: settings, wandering monsters, generator -----------------------------------

function levelPanel(l: LevelSpec): HTMLElement {
  const d = dungeon();
  const key = `${d.id}:${l.number}`;
  const wallset = bx().levels?.[key]?.wallset ?? "";
  // osrlib's generator lays out at least 12 by 12.
  const gen: Generator = { style: "passages", width: Math.max(12, l.width), height: Math.max(12, l.height), rooms: Math.max(1, Math.floor((Math.max(12, l.width) * Math.max(12, l.height)) / 36)), seed: null };
  return section(
    `Level ${l.number}: ${l.name}`,
    !selected,
    field("Name", text(l.name, (v) => change(() => void (l.name = v)))),
    field("Description", area(l.description, (v) => change(() => void (l.description = v), "map"), 2)),
    field("Referee notes", area(l.referee_notes, (v) => change(() => void (l.referee_notes = v), "map"), 2)),
    row(
      field("Width", num(l.width, (v) => change(() => resize(l, v ?? l.width, l.height)), { min: 1, max: MAX_SIZE })),
      field("Height", num(l.height, (v) => change(() => resize(l, l.width, v ?? l.height)), { min: 1, max: MAX_SIZE })),
    ),
    row(
      field("Light", select<LevelSpec["light"]>([["dark", "Dark"], ["daylight", "Daylight"], ["open_sky", "Open sky"]], l.light, (v) => change(() => void (l.light = v)))),
      field(
        "Wallset",
        select<string>([["", "Default"], ...WALLSET_IDS.map((w) => [w, w] as [string, string])], wallset, (v) =>
          change(() => {
            const levels = (bx().levels ??= {});
            const d = (levels[key] ??= {});
            if (v) d.wallset = v as WallsetId;
            else delete d.wallset;
            // Keep the level's wall looks and fixtures; drop the entry only when nothing is left.
            if (!Object.keys(d).length) delete levels[key];
          }),
        ),
      ),
    ),
    wanderingPanel(l),
    section(
      "Generate",
      false,
      h("p", { class: "dim small", textContent: "Lay out this level, then edit it by hand. This replaces the level's map, areas, features and stairs." }),
      field(
        "Layout",
        select<Generator["style"]>(
          [
            ["passages", "Rooms and passages: rooms set in rock, joined by passages"],
            ["accretion", "osrlib's: rooms built against each other's walls"],
          ],
          gen.style,
          (v) => void (gen.style = v),
        ),
      ),
      row(
        field("Width", num(gen.width, (v) => void (gen.width = v ?? gen.width), { min: 12, max: MAX_SIZE })),
        field("Height", num(gen.height, (v) => void (gen.height = v ?? gen.height), { min: 12, max: MAX_SIZE })),
        field("Rooms", num(gen.rooms, (v) => void (gen.rooms = v ?? gen.rooms), { min: 1, max: 40 })),
        field("Seed", num(gen.seed, (v) => void (gen.seed = v), { min: 0, blank: true })),
      ),
      row(
        button("Generate layout", () => void generateLevel(l, gen)),
        button("Stock the rooms", () => void stockLevel(l), "small"),
      ),
    ),
    row(
      button("Delete level", () => {
        if (!confirm(`Delete ${l.name}?`)) return;
        change(() => {
          removeLevel(d, l.number);
          cur.level = d.levels[0]!.number;
          selected = null;
          selectedWall = null;
        });
      }, "quiet small danger"),
    ),
  );
}

function wanderingPanel(l: LevelSpec): HTMLElement {
  const w = l.wandering;
  const table = w.table;
  const monsterOptions = (): [string, string][] => [...payloadOf(doc()).monsters.map((m) => [m.id, m.name] as [string, string]), ...monsters.map((m) => [m.id, m.name] as [string, string])];
  return section(
    "Wandering monsters",
    false,
    row(
      check("Wandering monsters", w.enabled, (v) => change(() => void (w.enabled = v))),
      field("Chance in six", num(w.chance_in_six, (v) => change(() => void (w.chance_in_six = v ?? 1)), { min: 0, max: 6 })),
      field("Every (turns)", num(w.interval_turns, (v) => change(() => void (w.interval_turns = v ?? 2)), { min: 1, max: 12 })),
    ),
    field(
      "Table",
      select<string>([["", `osrlib's table for level ${l.number}`], ["custom", "This level's own table"]], table ? "custom" : "", (v) =>
        void (async () => {
          if (!v) return change(() => void (w.table = null));
          try {
            const std = await api.call("get_encounter_table", { query: { level_number: l.number } });
            change(() => void (w.table = { ...std, rows: std.rows.map((r) => ({ ...r, requires: null })), id: `${dungeon().id}-${l.number}-wandering`, label: `${l.name} wandering monsters`, overrides_applied: [] } as NonNullable<typeof w.table>));
          } catch (e) {
            status(`Couldn't read osrlib's table: ${problem(e)}`, "bad");
          }
        })(),
      ),
      "A custom table starts as a copy of osrlib's.",
    ),
    table
      ? h(
          "div",
          { class: "ed-table" },
          field("Dice", text(table.dice, (v) => change(() => void (table.dice = v.trim() || "1d20")))),
          ...table.rows.map((r, i) => {
            const entry = r.entry;
            return row(
              num(r.roll, (v) => change(() => void (r.roll = v ?? 1)), { min: 1, max: 100 }),
              num(r.roll_max, (v) => change(() => void (r.roll_max = v)), { min: 1, max: 100, blank: true }),
              entry.kind === "monster"
                ? select<string>(monsterOptions(), entry.monster_ids[0], (v) =>
                    change(() => {
                      entry.monster_ids = [v];
                      r.name = monsters.find((m) => m.id === v)?.name ?? v;
                    }),
                  )
                : h("span", { class: "dim", textContent: r.name }),
              text(r.count_fixed !== null ? String(r.count_fixed) : (r.count_dice ?? ""), (v) =>
                change(() => {
                  if (/^\d+$/.test(v.trim())) {
                    r.count_fixed = Number(v);
                    r.count_dice = null;
                  } else {
                    r.count_dice = v.trim() || null;
                    r.count_fixed = null;
                  }
                }), "count"),
              oneCondition(ctx, "Only if", r.requires ?? null, (c) => (r.requires = c)),
              button("✕", () => change(() => void table.rows.splice(i, 1)), "quiet small"),
            );
          }),
          button("+ Row", () =>
            change(() => {
              const last = Math.max(0, ...table.rows.map((r) => r.roll_max ?? r.roll));
              const m = monsters[0];
              table.rows.push({ roll: last + 1, roll_max: null, name: m?.name ?? "giant rat", entry: { kind: "monster", monster_ids: [m?.id ?? "giant_rat"], variant_dice: null }, count_dice: "1d4", count_fixed: null, requires: null });
            }),
          ),
        )
      : null,
  );
}

interface Generator {
  /** "passages": BX's layout (src/editor/layout.ts), rooms in rock joined by passages, so no wall is
   * shared by two floor cells. "accretion": osrlib's, which builds rooms against existing walls. */
  style: "passages" | "accretion";
  width: number;
  height: number;
  rooms: number;
  seed: number | null;
}

async function generateLevel(l: LevelSpec, gen: Generator) {
  if ((l.areas.length || Object.keys(l.edges).length) && !confirm(`Replace the map of ${l.name}?`)) return;
  if (gen.style === "passages") {
    const g = layoutLevel({ width: gen.width, height: gen.height, rooms: gen.rooms, arrival: l.number === 1 ? "edge" : "anywhere", seed: gen.seed });
    change(() => {
      Object.assign(l, g.level, { features: [], transitions: [] });
      if (l.number !== 1) l.entrance = null;
      selected = g.stairsDown;
    });
    const arrival = g.level.entrance;
    const short = g.placed < gen.rooms ? ` Only ${g.placed} of ${gen.rooms} rooms fitted: make the level bigger for more.` : "";
    status(
      `Generated with seed ${g.seed}.${short} ${l.number === 1 && arrival ? `The party arrives at ${arrival[0]},${arrival[1]}. ` : ""}Stairs down could go at ${g.stairsDown[0]},${g.stairsDown[1]} (selected): add them with Stairs.`,
      short ? "" : "ok",
    );
    return;
  }
  try {
    status("Generating…");
    // The layout needs 36 cells per room.
    const rooms = Math.max(1, Math.min(gen.rooms, Math.floor((gen.width * gen.height) / 36)));
    const r = await api.call("generate_level", { body: { number: l.number, arrival: l.number === 1 ? "edge" : "anywhere", layout: { width: gen.width, height: gen.height, room_count: rooms }, seed: gen.seed } });
    const g = r.generated;
    change(() => {
      const keep = { number: l.number, name: l.name, description: l.description, referee_notes: l.referee_notes, light: l.light, wandering: l.wandering };
      Object.assign(l, g.level, keep);
      if (l.number !== 1) l.entrance = null;
      selected = g.stairs_down;
    });
    const arrival = g.level.entrance;
    status(`Generated with seed ${r.seed}. ${arrival ? `The party arrives at ${arrival[0]},${arrival[1]}. ` : ""}osrlib suggests stairs down at ${g.stairs_down[0]},${g.stairs_down[1]} (selected): add them with Stairs.`, "ok");
  } catch (e) {
    status(`Couldn't generate: ${problem(e)}`, "bad");
  }
}

async function stockLevel(l: LevelSpec) {
  if (!l.areas.length) return status("Make some rooms first, or generate a layout: stocking fills empty rooms.", "bad");
  try {
    status("Stocking…");
    const r = await api.call("generate_stocked_level", { body: { level: l as unknown as Parameters<typeof api.call<"generate_stocked_level">>[1]["body"]["level"] } });
    const s = r.stocked;
    change(() => {
      const keep = { name: l.name, description: l.description, referee_notes: l.referee_notes, transitions: l.transitions, entrance: l.entrance };
      Object.assign(l, s.level, keep);
    });
    status(`Stocked ${s.rooms.length} room${s.rooms.length === 1 ? "" : "s"} (seed ${r.seed}).`, "ok");
  } catch (e) {
    status(`Couldn't stock the level: ${problem(e)}`, "bad");
  }
}

// ---- Dungeon form and adventure settings -----------------------------------------------------

function drawDungeonForm() {
  const d: DungeonSpec = dungeon();
  const p = payloadOf(doc());
  $("settings").replaceChildren(
    h("h2", { textContent: d.name || d.id }),
    sitePanel(ctx, d),
    field("Name", text(d.name, (v) => change(() => void (d.name = v)))),
    field("Description", area(d.description, (v) => change(() => void (d.description = v)))),
    field("Referee notes", area(d.referee_notes, (v) => change(() => void (d.referee_notes = v)))),
    p.setting ? button(p.placement?.dungeons[d.id] ? `On the world map at hex ${p.placement.dungeons[d.id]!.at}` : "Not on the world map yet", () => (pickHex(p.placement?.dungeons[d.id]?.at ?? null), show("world")), "quiet small") : field("Travel from town (turns)", num(p.town.travel_turns[d.id] ?? 1, (v) => change(() => void (p.town.travel_turns[d.id] = v ?? 1)), { min: 0, max: 144 })),
    h("p", { class: "dim small", textContent: `id ${d.id} · ${d.levels.length} level${d.levels.length === 1 ? "" : "s"}` }),
    button("Delete dungeon", () => {
      if (!confirm(`Delete ${d.name} and all its levels?`)) return;
      change(() => {
        deleteDungeon(doc(), bx(), d.id);
        cur = { dungeon: payloadOf(doc()).dungeons[0]!.id, level: 1 };
        view = "settings";
      });
    }, "quiet small danger"),
  );
}

type RuleKey = keyof RulesetInput;
const RULE_BOOLS: [RuleKey, string][] = [
  ["hp_reroll_at_first_level", "Reroll 1s and 2s for first-level hit points"],
  ["max_hp_at_first_level", "Maximum hit points at first level"],
  ["variable_weapon_damage", "Weapon damage by weapon (off: every weapon 1d6)"],
  ["individual_initiative", "Initiative by combatant, not by side"],
  ["weapon_reload", "Crossbows take a round to reload"],
  ["magic_item_death_save", "Magic items save when their owner dies"],
  ["deprivation_penalties", "Hunger and thirst penalties"],
  ["aoe_friendly_fire", "Area spells hit friends too"],
  ["formation_width_limit", "Limit how many fight abreast"],
  ["failed_trap_removal_springs", "A failed trap removal springs the trap"],
  ["back_stab_needs_both_skills", "Back-stab needs both move silently and hide"],
  ["readying_takes_action", "Readying a weapon or shield in a fight takes the member's action"],
];

function drawSettings() {
  const p = payloadOf(doc());
  const b = bx();
  const home = homeTown(p);
  // A map keeps its own hours.
  const hours = p.setting ?? p;
  const party = (p.party ??= { min_level: 1, max_level: 3, min_size: 1, max_size: 6 });
  const rules = b.ruleset ?? {};
  const setRule = (k: RuleKey, v: unknown) =>
    change(() => {
      const r = { ...(b.ruleset ?? {}) } as Record<string, unknown>;
      if (v === "" || v === undefined) delete r[k];
      else r[k] = v;
      b.ruleset = Object.keys(r).length ? (r as RulesetInput) : undefined;
      if (!b.ruleset) delete b.ruleset;
    });
  const tri = (k: RuleKey) => select<string>([["", "osrlib's default"], ["on", "on"], ["off", "off"]], rules[k] === undefined ? "" : rules[k] ? "on" : "off", (v) => setRule(k, v === "" ? "" : v === "on"));
  b.title ??= {};
  $("settings").replaceChildren(
    h("h2", { textContent: "Adventure settings" }),
    section(
      "The adventure",
      true,
      field("Name", text(p.name, (v) => change(() => void (p.name = v.trim() || p.name)))),
      field("Description", area(p.description, (v) => change(() => void (p.description = v)))),
      field("Hooks", area(p.hooks.join("\n"), (v) => change(() => void (p.hooks = v.split("\n").map((x) => x.trim()).filter(Boolean)))), "One rumour or reason to go per line."),
      row(
        field("Start hour", num(p.start_hour, (v) => change(() => void (p.start_hour = v ?? 8)), { min: 0, max: 23 })),
        field("Dawn", num(hours.dawn_hour, (v) => change(() => void (hours.dawn_hour = v ?? 6)), { min: 0, max: 23 })),
        field("Dusk", num(hours.dusk_hour, (v) => change(() => void (hours.dusk_hour = v ?? 18)), { min: 0, max: 23 })),
      ),
    ),
    section(
      "The party",
      true,
      row(
        field("Lowest level", num(party.min_level, (v) => change(() => void (party.min_level = v ?? 1)), { min: 1, max: 14 })),
        field("Highest level", num(party.max_level, (v) => change(() => void (party.max_level = v ?? party.min_level)), { min: 1, max: 14 })),
      ),
      row(
        field("Fewest members", num(party.min_size, (v) => change(() => void (party.min_size = v)), { min: 1, max: 6, blank: true })),
        field("Most members", num(party.max_size, (v) => change(() => void (party.max_size = v)), { min: 1, max: 6, blank: true }), "BX parties have at most six characters. Hirelings come on top."),
      ),
    ),
    section(
      "Town",
      true,
      field("Name", text(home.name, (v) => change(() => void (home.name = v)))),
      field("Description", area(home.description, (v) => change(() => void (home.description = v)))),
      descriptionVariants(ctx, home),
      button("Services, temple prices, hirelings, travel and rumours…", () => show("town"), "quiet small"),
    ),
    section(
      "Presentation (BX)",
      true,
      field("Picture", adventureIconPicker(b.title.icon, (v) => change(() => void (b.title!.icon = v))), "Shown on the title screen, where players choose an adventure."),
      field("Subtitle", text(b.title.subtitle ?? "", (v) => change(() => void (b.title!.subtitle = v || undefined)))),
      field("Credits", text(b.title.credits ?? "", (v) => change(() => void (b.title!.credits = v || undefined)))),
      field("Opening text", area(b.start_text ?? "", (v) => change(() => void (b.start_text = v || undefined))), "Shown when a new game starts."),
    ),
    section(
      "Rules options",
      false,
      h("p", { class: "dim small", textContent: "osrlib's optional rules for games of this module. BX sends them when a game starts." }),
      field("Ability scores", select<string>([["", "osrlib's default"], ["3d6", "3d6 in order"], ["4d6_drop_lowest", "4d6, drop the lowest"]], (rules.ability_score_method as string) ?? "", (v) => setRule("ability_score_method", v))),
      field("Encumbrance", select<string>([["", "osrlib's default"], ["none", "None"], ["basic", "Basic"], ["detailed", "Detailed"]], (rules.encumbrance as string) ?? "", (v) => setRule("encumbrance", v))),
      field("Experience", select<string>([["", "osrlib's default"], ["on_return", "Awarded on returning to town"], ["immediate", "Awarded at once"]], (rules.xp_award_timing as string) ?? "", (v) => setRule("xp_award_timing", v))),
      field("Turns on the grid", select<string>([["", "BX's choice (one member at a time)"], ["combatants", "One member at a time, Gold Box style"], ["phases", "By phases: move, missiles, spells, melee"]], (rules.tactical_side_turns as string) ?? "", (v) => setRule("tactical_side_turns", v)), "How the party shares its turn under side initiative."),
      field("A thief back-stabs a foe someone else is fighting, from behind", tri("back_stab_engaged_foe")),
      ...RULE_BOOLS.map(([k, label]) => field(label, tri(k))),
    ),
  );
}

/** A row of the adventure pictures to choose from, the chosen one ringed. */
function adventureIconPicker(value: string | undefined, set: (v: string) => void): HTMLElement {
  const current = adventureIconId(value);
  return h(
    "div",
    { class: "ed-icon-pick", role: "radiogroup", "aria-label": "Adventure picture" },
    ...ADVENTURE_ICONS.map((i) =>
      h("button", {
        type: "button",
        role: "radio",
        "aria-checked": String(i.id === current),
        title: i.name,
        "aria-label": i.name,
        class: i.id === current ? "on" : "",
        innerHTML: adventureIcon(i.id, 52),
        onclick: () => set(i.id),
      }),
    ),
  );
}

// ---- Boot ------------------------------------------------------------------------------------

async function loadCatalogs() {
  const all = async (op: "list_monsters" | "list_equipment") => {
    const out: MonsterInfo[] = [];
    for (let offset = 0; ; offset += 200) {
      const page = await api.call(op, { query: { limit: 200, offset } });
      out.push(...(page.items as { id: string; name: string }[]).map((x) => ({ id: x.id, name: x.name })));
      if (page.items.length < 200) break;
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  [monsters, equipment] = await Promise.all([all("list_monsters"), all("list_equipment")]);
}

async function boot() {
  registerBundledSidecars();
  const el = $("engine");
  const bar = showBootProgress(transport, el);
  try {
    const info = await transport.boot();
    bar.done();
    // The built-in adventures as this build ships them, as the game installs them, so New… copies the
    // current ones even when the editor is opened before the game after an update.
    el.textContent = "Installing the adventures…";
    await installBundledAdventures(api);
    registerOfflineCache(new URL("../", document.baseURI));
    el.textContent = `bxapi ${info.bxapi} · osrlib ${info.osrlib}`;
    el.className = "engine ok";
  } catch (e) {
    bar.done();
    el.textContent = e instanceof EngineInUseError ? e.message : `The rules engine didn't start: ${problem(e)}`;
    el.className = "engine bad";
    return;
  }
  await loadCatalogs();
  const want = new URLSearchParams(location.search).get("project") ?? localStorage.getItem("bx.editor.project");
  const p = (want ? await getProject(want) : undefined) ?? (await listProjects().then((l) => (l[0] ? getProject(l[0].id) : undefined)));
  if (p) await openProject(p);
  else await createProject(blankAdventure("A new adventure"), null);
  $("ed").hidden = false;
  setTool("select");
}

if (developerMode()) Object.assign(window, { bxEditor: { api, get project() { return project; }, change, render, payloadOf, levelOf, carve, newArea } });
void boot();
