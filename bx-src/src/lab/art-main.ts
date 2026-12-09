// The art gallery: every asset in the manifest, grouped by category.
import { assets } from "../art/manifest";
import "@fontsource/cinzel/700.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";

const all = assets();
const cats = [...new Set(all.map((a) => a.category))];
const tabs = document.getElementById("art-tabs")!;
const body = document.getElementById("art-body")!;

function show(cat: string) {
  for (const b of tabs.querySelectorAll("button")) b.classList.toggle("on", b.textContent?.startsWith(cat) ?? false);
  const grid = document.createElement("div");
  grid.className = "art-grid";
  for (const a of all.filter((x) => x.category === cat)) {
    const cell = document.createElement("div");
    cell.className = `art-cell${a.size[0] > 200 ? " art-wide" : ""}`;
    cell.innerHTML = `${a.render()}<small>${a.name}<br>${a.id}</small>`;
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
