// A form built from a JSON Schema, for the debug console's commands. It covers what pydantic writes for
// osrlib's commands: objects, const fields, enums, strings, numbers, booleans, arrays, "X or null"
// unions, other unions (as a variant picker) and $refs into $defs. A field left empty is left out of the
// value, so the command gets its default.

export type Schema = {
  type?: string | string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: unknown[];
  const?: unknown;
  anyOf?: Schema[];
  oneOf?: Schema[];
  $ref?: string;
  $defs?: Record<string, Schema>;
  title?: string;
  description?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
};

export interface Suggestion {
  value: string;
  label?: string;
}

/** Suggested values for a field, by its name (like character_id), from the current game state. */
export type Suggest = (field: string) => Suggestion[];

export interface Field {
  el: HTMLElement;
  /** The value, or undefined to leave the field out. */
  get(): unknown;
}

let uid = 0;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el: HTMLElementTagNameMap[K] = document.createElement(tag);
  const { dataset, ...rest } = props as { dataset?: Record<string, string> };
  Object.assign(el, rest);
  if (dataset) Object.assign(el.dataset, dataset);
  el.append(...kids);
  return el;
}

function resolve(s: Schema, root: Schema): Schema {
  let cur = s;
  for (let i = 0; cur.$ref && i < 20; i++) {
    const name = cur.$ref.replace(/^#\/\$defs\//, "");
    cur = { ...root.$defs?.[name], ...Object.fromEntries(Object.entries(cur).filter(([k]) => k !== "$ref")) };
  }
  return cur;
}

const isNull = (s: Schema) => s.type === "null";
const firstLine = (t?: string) => (t ?? "").split("\n\n")[0]!.replace(/\n/g, " ");

/** Build the form for `schema` (a command's json_schema). */
export function buildForm(schema: Schema, suggest: Suggest): Field {
  return field(schema, schema, "", true, suggest);
}

function field(raw: Schema, root: Schema, name: string, required: boolean, suggest: Suggest): Field {
  const s = resolve(raw, root);
  if (s.const !== undefined) return { el: h("span", { className: "const" }, JSON.stringify(s.const)), get: () => s.const };

  const union = s.anyOf ?? s.oneOf;
  if (union) {
    const options = union.filter((o) => !isNull(o));
    if (options.length === 1) {
      // "X or null": the field for X, where empty means null (the default).
      return field({ ...options[0], description: s.description ?? options[0]!.description, default: s.default }, root, name, false, suggest);
    }
    return variant(options, root, name, required, suggest);
  }

  const type = Array.isArray(s.type) ? s.type.find((t) => t !== "null") : s.type;
  if (s.enum) {
    const select = h("select");
    if (!required) select.append(h("option", { value: "", textContent: s.default != null ? `(default: ${String(s.default)})` : "—" }));
    for (const v of s.enum) select.append(h("option", { value: JSON.stringify(v), textContent: String(v) }));
    return { el: select, get: () => (select.value === "" ? undefined : JSON.parse(select.value)) };
  }
  if (type === "boolean") {
    const box = h("input", { type: "checkbox", checked: s.default === true });
    return { el: h("label", { className: "check" }, box), get: () => (box.checked === (s.default === true) && !required ? undefined : box.checked) };
  }
  if (type === "integer" || type === "number") {
    const input = h("input", { type: "number", placeholder: s.default != null ? String(s.default) : "" });
    if (s.minimum !== undefined) input.min = String(s.minimum);
    if (s.maximum !== undefined) input.max = String(s.maximum);
    if (type === "integer") input.step = "1";
    return { el: input, get: () => (input.value === "" ? undefined : Number(input.value)) };
  }
  if (type === "array") return array(s, root, name, suggest);
  if (type === "object" || s.properties) return object(s, root, suggest);

  // string (and anything else): free text, with suggestions for id fields.
  const input = h("input", { type: "text", placeholder: s.default != null ? String(s.default) : "" });
  const options = suggest(name);
  if (options.length) {
    const list = h("datalist", { id: `dl-${++uid}` });
    for (const o of options) list.append(h("option", { value: o.value, label: o.label ?? "" }));
    input.setAttribute("list", list.id);
    return { el: h("span", { className: "suggest" }, input, list), get: () => (input.value === "" ? undefined : input.value) };
  }
  return { el: input, get: () => (input.value === "" ? undefined : input.value) };
}

function object(s: Schema, root: Schema, suggest: Suggest): Field {
  const box = h("div", { className: "obj" });
  const fields: [string, Field][] = [];
  for (const [key, prop] of Object.entries(s.properties ?? {})) {
    if (key === "source") continue; // who issued the command: not something to type in the console
    const req = s.required?.includes(key) ?? false;
    const f = field(prop, root, key, req, suggest);
    const p = resolve(prop, root);
    const label = h("span", { className: "key" + (req ? " req" : ""), textContent: key, title: firstLine(p.description ?? prop.description) });
    box.append(h("div", { className: "row" }, label, f.el));
    fields.push([key, f]);
  }
  return {
    el: box,
    get() {
      const out: Record<string, unknown> = {};
      for (const [k, f] of fields) {
        const v = f.get();
        if (v !== undefined) out[k] = v;
      }
      return out;
    },
  };
}

function array(s: Schema, root: Schema, name: string, suggest: Suggest): Field {
  const box = h("div", { className: "arr" });
  const rows: { row: HTMLElement; f: Field }[] = [];
  const itemName = name.replace(/_ids$/, "_id").replace(/s$/, "");
  const add = h("button", { type: "button", className: "small", textContent: "+ add" });
  const addRow = () => {
    const f = field(s.items ?? {}, root, itemName, true, suggest);
    const del = h("button", { type: "button", className: "small", textContent: "×", title: "Remove" });
    const row = h("div", { className: "item" }, f.el, del);
    const entry = { row, f };
    del.onclick = () => {
      rows.splice(rows.indexOf(entry), 1);
      row.remove();
    };
    rows.push(entry);
    box.insertBefore(row, add);
  };
  add.onclick = addRow;
  box.append(add);
  return {
    el: box,
    get: () => (rows.length ? rows.map((r) => r.f.get()).filter((v) => v !== undefined) : undefined),
  };
}

function variant(options: Schema[], root: Schema, name: string, required: boolean, suggest: Suggest): Field {
  const box = h("div", { className: "variant" });
  const select = h("select");
  if (!required) select.append(h("option", { value: "", textContent: "—" }));
  options.forEach((o, i) => {
    const r = resolve(o, root);
    select.append(h("option", { value: String(i), textContent: r.title ?? (Array.isArray(r.type) ? r.type.join("|") : r.type) ?? `option ${i + 1}` }));
  });
  let current: Field | null = null;
  const slot = h("div");
  const pick = () => {
    slot.replaceChildren();
    current = select.value === "" ? null : field(options[Number(select.value)]!, root, name, true, suggest);
    if (current) slot.append(current.el);
  };
  select.onchange = pick;
  pick();
  box.append(select, slot);
  return { el: box, get: () => current?.get() };
}
