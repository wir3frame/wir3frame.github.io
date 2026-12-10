// The art gallery: every asset in the manifest, grouped by category.
import { assets } from "../art/manifest";
import "@fontsource/cinzel/700.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";

const all = assets();
const cats = [...new Set(all.map((a) => a.category))];
const tabs = document.getElementById("art-tabs")!;
const body = document.getElementById("art-body")!;

/** A large view of one asset, drawn afresh at the screen's size. Click or Escape closes it. */
function zoom(a: (typeof all)[number]) {
  const box = document.createElement("div");
  box.className = "art-zoom";
  box.innerHTML = `<figure>${a.render()}<figcaption>${a.name} · ${a.id} · ${a.size.join(" × ")}<br><small>${a.source}</small></figcaption></figure>`;
  const close = () => {
    box.remove();
    removeEventListener("keydown", key);
  };
  const key = (e: KeyboardEvent) => e.key === "Escape" && close();
  box.onclick = close;
  addEventListener("keydown", key);
  document.body.append(box);
}

function show(cat: string) {
  for (const b of tabs.querySelectorAll("button")) b.classList.toggle("on", b.textContent?.startsWith(cat) ?? false);
  const grid = document.createElement("div");
  grid.className = "art-grid";
  // A to Z by name ("Level 2" before "Level 10"), then by id for tiles that share a name.
  const sorted = all.filter((x) => x.category === cat).sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true, sensitivity: "base" }) || x.id.localeCompare(y.id));
  for (const a of sorted) {
    const cell = document.createElement("div");
    cell.className = `art-cell${a.size[0] > 200 ? " art-wide" : ""}`;
    cell.innerHTML = `${a.render()}<small>${a.name}<br>${a.id}</small>`;
    cell.title = "Click to see it large";
    cell.onclick = () => zoom(a);
    grid.append(cell);
  }
  body.replaceChildren(grid);
  history.replaceState(null, "", `#${encodeURIComponent(cat)}`);
}

for (const c of cats) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = `${c} (${all.filter((a) => a.category === c).length})`;
  b.onclick = () => show(c);
  tabs.append(b);
}
show(decodeURIComponent(location.hash.slice(1)) || cats[0]!);
