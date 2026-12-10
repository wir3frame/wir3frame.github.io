// 3D view test page: both renderers follow one camera; a benchmark plays a fixed walk with each
// renderer alone and reports frame rate, slow frames and time spent in our render code.
import { type Action, CameraRig, type Pose, tour } from "../view3d/camera";
import { CssView } from "../view3d/css-view";
import { type Level, TEST_MAP, levelFaces, parseAsciiLevel } from "../view3d/map";
import { SvgView } from "../view3d/svg-view";
import { FIXTURES } from "../view3d/wall-looks";
import { GREY_STONE, WALLSETS } from "../view3d/wallset";

type Mode = "both" | "svg" | "css";

const level: Level = parseAsciiLevel(TEST_MAP);
const [sx, sy] = level.entrance ?? [0, 0];
const at = new URLSearchParams(location.search).get("at")?.split(",");
const START: Pose = at?.length === 3 ? { x: Number(at[0]), y: Number(at[1]), facing: at[2] as Pose["facing"] } : { x: sx, y: sy, facing: "east" };

// Variants for comparison: ?shade=opacity and/or ?warm=off; ?wallset=<id> picks the SVG view's set.
// Dressing: ?look=<wall look id> and ?door=<door look id> put one look on every wall or door
// (otherwise each gets one at random), and ?fixtures=1 lines the first corridor with every fixture.
const params = new URLSearchParams(location.search);
{
  const faces = levelFaces(level);
  const look = params.get("look");
  const door = params.get("door");
  const sides = ["1,0:north", "1,0:south", "2,0:north", "2,0:south", "3,0:north", "3,0:south", "4,0:north", "4,0:south", "5,0:north"];
  level.dress = {
    seed: params.get("seed") ?? "lab",
    walls: look ? Object.fromEntries(faces.filter((f) => f.kind === "wall").map((f) => [f.key, look])) : undefined,
    doors: door ? Object.fromEntries(faces.filter((f) => f.kind === "door").map((f) => [f.key, door])) : undefined,
    fixtures: params.get("fixtures") ? Object.fromEntries(FIXTURES.map((f, i) => [sides[i % sides.length]!, f.id])) : undefined,
  };
}
const svgView = new SvgView(document.getElementById("host-svg")!, level, WALLSETS.find((w) => w.id === params.get("wallset")) ?? GREY_STONE);
const cssView = new CssView(document.getElementById("host-css")!, level, GREY_STONE, 640, 400, {
  shading: params.get("shade") === "opacity" ? "opacity" : "gradient",
  warmBlend: params.get("warm") !== "off",
});
let rig = new CameraRig(level, START);
let mode: Mode = "both";

const panels = {
  svg: document.querySelector<HTMLElement>('[data-view="svg"]')!,
  css: document.querySelector<HTMLElement>('[data-view="css"]')!,
};
const statEls = { svg: document.getElementById("stat-svg")!, css: document.getElementById("stat-css")! };

function setMode(m: Mode) {
  mode = m;
  panels.svg.hidden = m === "css";
  panels.css.hidden = m === "svg";
  (document.getElementById("mode") as HTMLSelectElement).value = m;
}

// Minimap ------------------------------------------------------------------------------------
const mini = document.getElementById("minimap") as unknown as SVGSVGElement;
mini.setAttribute("viewBox", `-0.3 -0.3 ${level.width + 0.6} ${level.height + 0.6}`);
const wallPath = levelFaces(level)
  .map((f) => `M${f.x0} ${f.y0}L${f.x1} ${f.y1}`)
  .join("");
const doorPath = levelFaces(level)
  .filter((f) => f.kind === "door")
  .map((f) => `M${f.x0} ${f.y0}L${f.x1} ${f.y1}`)
  .join("");
mini.innerHTML = `<rect x="0" y="0" width="${level.width}" height="${level.height}" rx="0.3" fill="#1c1930"/>
  <path d="${wallPath}" stroke="#8a8670" stroke-width="0.12" stroke-linecap="round"/>
  <path d="${doorPath}" stroke="#c58a4a" stroke-width="0.2" stroke-linecap="round"/>
  <path id="mini-party" d="M0 -0.32 L0.24 0.22 L0 0.1 L-0.24 0.22 Z" fill="#f39c12"/>`;
const miniParty = mini.querySelector("#mini-party")!;

// Frame loop -----------------------------------------------------------------------------------
interface Sample {
  frameMs: number[];
  renderMs: number[];
}
let sampling: { which: "svg" | "css"; data: Sample } | null = null;
const recent = { svg: [] as number[], css: [] as number[] };
let lastFrame = performance.now();

function frame(now: number) {
  const dt = now - lastFrame;
  lastFrame = now;
  const cam = rig.update(now);
  for (const which of ["svg", "css"] as const) {
    if (mode !== "both" && mode !== which) continue;
    const t0 = performance.now();
    (which === "svg" ? svgView : cssView).render(cam, now);
    const ms = performance.now() - t0;
    const r = recent[which];
    r.push(ms);
    if (r.length > 60) r.shift();
    if (sampling?.which === which) {
      sampling.data.frameMs.push(dt);
      sampling.data.renderMs.push(ms);
    }
  }
  miniParty.setAttribute("transform", `translate(${cam.x} ${cam.y}) rotate(${(cam.yaw * 180) / Math.PI})`);
  requestAnimationFrame(frame);
}

setInterval(() => {
  for (const which of ["svg", "css"] as const) {
    const r = recent[which];
    const avg = r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
    const prims = (which === "svg" ? svgView : cssView).stats.prims;
    statEls[which].textContent = `${avg.toFixed(2)} ms/frame in our code · ${prims} ${which === "svg" ? "polygons" : "elements"}`;
  }
}, 500);

requestAnimationFrame(frame);

// Input ----------------------------------------------------------------------------------------
const KEYS: Record<string, Action> = {
  ArrowUp: "forward",
  w: "forward",
  ArrowDown: "back",
  s: "back",
  ArrowLeft: "left",
  a: "left",
  q: "left",
  ArrowRight: "right",
  d: "right",
  e: "right",
};
window.addEventListener("keydown", (e: KeyboardEvent) => {
  const a = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (a && !sampling && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) {
    e.preventDefault();
    rig.act(a);
  }
});
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-act]")) {
  b.addEventListener("click", () => !sampling && rig.act(b.dataset.act as Action));
}
document.getElementById("mode")!.addEventListener("change", (e) => setMode((e.target as HTMLSelectElement).value as Mode));
if (params.get("mode") === "svg" || params.get("mode") === "css") setMode(params.get("mode") as Mode);

// Benchmark ------------------------------------------------------------------------------------
const WALK = tour(level, START, 24);

function summarise(s: Sample) {
  const frames = s.frameMs.slice(2); // skip the frames that start the run
  const total = frames.reduce((a, b) => a + b, 0);
  const sorted = [...frames].sort((a, b) => a - b);
  const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
  const render = [...s.renderMs].sort((a, b) => a - b);
  return {
    fps: frames.length / (total / 1000),
    p95: pct(0.95),
    worst: sorted[sorted.length - 1] ?? 0,
    slow: frames.filter((f) => f > 20).length,
    frames: frames.length,
    renderAvg: s.renderMs.reduce((a, b) => a + b, 0) / Math.max(1, s.renderMs.length),
    renderP95: render[Math.min(render.length - 1, Math.floor(render.length * 0.95))] ?? 0,
  };
}

async function runWalk(which: "svg" | "css") {
  setMode(which);
  rig = new CameraRig(level, START);
  await new Promise((r) => setTimeout(r, 300));
  const data: Sample = { frameMs: [], renderMs: [] };
  sampling = { which, data };
  for (const a of WALK) {
    rig.act(a);
    while (rig.busy) await new Promise((r) => requestAnimationFrame(r));
  }
  sampling = null;
  return summarise(data);
}

const results: Record<string, ReturnType<typeof summarise>> = {};
(window as unknown as { bxLab: unknown }).bxLab = { results, walk: WALK, level, run: () => bench() };

async function bench() {
  const btn = document.getElementById("bench") as HTMLButtonElement;
  btn.disabled = true;
  const out = document.getElementById("results")!;
  out.textContent = "Running A…";
  results.svg = await runWalk("svg");
  out.textContent = "Running B…";
  results.css = await runWalk("css");
  setMode("both");
  rig = new CameraRig(level, START);
  const row = (name: string, r: ReturnType<typeof summarise>) =>
    `<tr><td>${name}</td><td>${r.fps.toFixed(0)}</td><td>${r.p95.toFixed(1)} ms</td><td>${r.worst.toFixed(1)} ms</td><td>${r.slow}/${r.frames}</td><td>${r.renderAvg.toFixed(2)} / ${r.renderP95.toFixed(2)} ms</td></tr>`;
  out.innerHTML = `<table><tr><th></th><th>fps</th><th>p95 frame</th><th>worst</th><th>frames &gt;20 ms</th><th>our code avg / p95</th></tr>${row("A · SVG", results.svg)}${row("B · CSS 3D", results.css)}</table>`;
  btn.disabled = false;
}
document.getElementById("bench")!.addEventListener("click", () => void bench());

