// The isometric lab (TACTICAL-PLAN.md T2): any level of any installed adventure drawn as a tactical
// battle draws its ground, in its own wallset or any other, plus the worst case for speed (a full
// 128 × 128-square field). The benchmark pans for four seconds and reports the frame times.
import { BxApi } from "../engine/api";
import type { Adventure, LevelSpec } from "../engine/bxapi";
import { EngineInUseError, LocalTransport } from "../engine/local-engine";
import { levelPicture } from "../editor/level-iso";
import { piecesOfLevel } from "../module/setpiece-place";
import { worstCaseField } from "../iso/fields";
import { type IsoField, IsoView } from "../iso/iso";
import { sidecarFor } from "../module/bxmod";
import { installBundledAdventures } from "../game/setup";
import { WALLSETS, wallsetForLevel } from "../view3d/wallset";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const advSel = $<HTMLSelectElement>("iso-adventure");
const levelSel = $<HTMLSelectElement>("iso-level");
const wsSel = $<HTMLSelectElement>("iso-wallset");
const stat = $("iso-stat");
const view = new IsoView($("iso-host"));
const WORST = "worst";

const option = (value: string, text: string) => Object.assign(document.createElement("option"), { value, textContent: text });
wsSel.replaceChildren(option("", "The level's own"), ...WALLSETS.map((w) => option(w.id, w.name)));

const transport = new LocalTransport(new URL("../engine/", document.baseURI).href);
const api = new BxApi(transport, "referee");
const adventures = new Map<string, { name: string; payload: Adventure }>();
let levels: { key: string; spec: LevelSpec; dungeon: string }[] = [];

async function boot() {
  try {
    await transport.boot();
    // The bundled adventures and their sidecars (each level's wallset), as the title screen has them.
    await installBundledAdventures(api);
    const list = await api.call("list_adventures", { query: { limit: 200 } });
    for (const a of list.items) {
      if (!a.id || a.builtin) continue;
      const doc = await api.call("get_adventure_document", { path: { adventure_id: a.id } });
      adventures.set(a.id, { name: a.name, payload: doc.payload as unknown as Adventure });
    }
  } catch (e) {
    bootNote = e instanceof EngineInUseError ? `${e.message} Only the worst case can be drawn.` : `The engine didn't start: ${String(e)}`;
  }
  advSel.replaceChildren(...[...adventures].map(([id, a]) => option(id, a.name)), option(WORST, "Worst case: 128 × 128 squares"));
  const want = new URLSearchParams(location.search).get("adventure");
  if (want) advSel.value = want;
  chooseAdventure();
}

function chooseAdventure() {
  const a = adventures.get(advSel.value);
  levels = a ? a.payload.dungeons.flatMap((d) => d.levels.map((l) => ({ key: `${d.id}:${l.number}`, spec: l, dungeon: d.name }))) : [];
  levelSel.replaceChildren(...levels.map((l) => option(l.key, `${l.dungeon} · ${l.spec.name || `level ${l.spec.number}`}`)));
  levelSel.disabled = !levels.length;
  show();
}

function show() {
  let field: IsoField;
  let wsId = wsSel.value;
  if (advSel.value === WORST) {
    field = worstCaseField();
    wsId ||= "grey-stone";
  } else {
    const l = levels.find((x) => x.key === levelSel.value);
    if (!l) return;
    const a = adventures.get(advSel.value)!;
    const bx = sidecarFor(a.name);
    const dressing = bx?.levels?.[l.key];
    field = levelPicture(l.spec, dressing, piecesOfLevel(l.spec, l.key.slice(0, l.key.lastIndexOf(":")), bx), l.key);
    const chosen = dressing?.wallset;
    wsId ||= wallsetForLevel(l.spec.light, l.spec.number, chosen).id;
  }
  view.setWallset(WALLSETS.find((w) => w.id === wsId) ?? WALLSETS[0]!);
  view.setField(field);
  view.fit();
  report();
}

let frames: number[] = [];
let last = performance.now();
let bootNote = "";
function report(extra = "") {
  const nodes = view.svg.querySelectorAll(".iso-floor > *, .iso-depth > *").length;
  stat.textContent = `turn ${view.turn * 90}° · zoom ${view.zoom.toFixed(2)} · ${nodes} elements drawn · last draw ${view.lastDrawMs.toFixed(1)} ms${extra}${bootNote ? ` · ${bootNote}` : ""}`;
}
view.onView = () => report();

async function bench() {
  frames = [];
  const draws: number[] = [];
  const start = performance.now();
  last = start;
  view.zoomBy(1 / view.zoom);
  await new Promise<void>((done) => {
    const step = (now: number) => {
      frames.push(now - last);
      last = now;
      const before = view.lastDrawMs;
      const t = (now - start) / 4000;
      view.pan(Math.cos(t * Math.PI * 4) * 14, Math.sin(t * Math.PI * 2) * 9);
      if (view.lastDrawMs !== before) draws.push(view.lastDrawMs);
      if (now - start < 4000) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
  const sorted = [...frames.slice(1)].sort((a, b) => a - b);
  const avg = sorted.reduce((s, x) => s + x, 0) / sorted.length;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  report(` · bench: ${(1000 / avg).toFixed(0)} fps, p95 frame ${p95.toFixed(1)} ms, ${draws.length} redraws (slowest ${Math.max(0, ...draws).toFixed(1)} ms)`);
}

advSel.addEventListener("change", chooseAdventure);
levelSel.addEventListener("change", show);
wsSel.addEventListener("change", show);
$("iso-left").addEventListener("click", () => view.rotate(-1));
$("iso-right").addEventListener("click", () => view.rotate(1));
$("iso-fit").addEventListener("click", () => view.fit());
$("iso-bench").addEventListener("click", () => void bench());
document.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLSelectElement) return;
  if (e.key === "q") view.rotate(-1);
  if (e.key === "e") view.rotate(1);
});
void boot();
Object.assign(window, { isoView: view });
