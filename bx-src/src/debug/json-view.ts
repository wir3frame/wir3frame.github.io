// A collapsible JSON tree for the debug console's inspector. Objects and arrays fold with <details>;
// the top levels start open. Expanded branches are remembered by path across redraws.

const open = new Set<string>(["$"]);

export function jsonTree(value: unknown, openDepth = 1): HTMLElement {
  const root = document.createElement("div");
  root.className = "json";
  root.append(node(value, "$", 0, openDepth));
  return root;
}

function node(value: unknown, path: string, depth: number, openDepth: number): Node {
  if (value === null || typeof value !== "object") {
    const span = document.createElement("span");
    span.className = `v ${value === null ? "null" : typeof value}`;
    span.textContent = typeof value === "string" ? JSON.stringify(value) : String(value) + (typeof value === "bigint" ? "" : "");
    return span;
  }
  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value);
  if (!entries.length) {
    const span = document.createElement("span");
    span.className = "v empty";
    span.textContent = Array.isArray(value) ? "[]" : "{}";
    return span;
  }
  const details = document.createElement("details");
  details.open = open.has(path) || (depth < openDepth && !open.has("!" + path));
  details.ontoggle = () => {
    if (details.open) {
      open.add(path);
      open.delete("!" + path);
    } else {
      open.delete(path);
      open.add("!" + path);
    }
    if (details.open && !details.dataset.filled) fill();
  };
  const summary = document.createElement("summary");
  summary.textContent = Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`;
  details.append(summary);
  // Children are built when first opened, so a large view stays quick to draw.
  const fill = () => {
    details.dataset.filled = "1";
    for (const [k, v] of entries) {
      const row = document.createElement("div");
      row.className = "kv";
      const key = document.createElement("span");
      key.className = "k";
      key.textContent = k;
      row.append(key, node(v, `${path}.${k}`, depth + 1, openDepth));
      details.append(row);
    }
  };
  if (details.open) fill();
  return details;
}
