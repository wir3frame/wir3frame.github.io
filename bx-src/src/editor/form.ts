// Small form controls for the editor's panels. Each calls `set` with the new value when the author
// finishes an edit (change, not every keystroke), so one edit is one undo step.
import { h } from "../game/dom";

type Set<T> = (v: T) => void;

export function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  return h("label", { class: "ed-field" }, h("span", { class: "ed-label", textContent: label }), control, hint ? h("small", { class: "dim", textContent: hint }) : null);
}

export function text(value: string, set: Set<string>, placeholder = ""): HTMLInputElement {
  const el = h("input", { type: "text", value, placeholder }) as HTMLInputElement;
  el.addEventListener("change", () => set(el.value));
  return el;
}

export function area(value: string, set: Set<string>, rows = 3): HTMLTextAreaElement {
  const el = h("textarea", { rows }) as HTMLTextAreaElement;
  el.value = value;
  el.addEventListener("change", () => set(el.value));
  return el;
}

export function num(value: number | null, set: Set<number | null>, opts: { min?: number; max?: number; step?: number; blank?: boolean } = {}): HTMLInputElement {
  const el = h("input", { type: "number", value: value === null ? "" : String(value), min: opts.min, max: opts.max, step: opts.step ?? 1 }) as HTMLInputElement;
  el.addEventListener("change", () => {
    if (el.value === "" && opts.blank) return set(null);
    let n = Number(el.value);
    if (!Number.isFinite(n)) n = opts.min ?? 0;
    if (opts.min !== undefined) n = Math.max(opts.min, n);
    if (opts.max !== undefined) n = Math.min(opts.max, n);
    el.value = String(n);
    set(n);
  });
  return el;
}

export function check(label: string, value: boolean, set: Set<boolean>, hint?: string): HTMLElement {
  const box = h("input", { type: "checkbox", checked: value }) as HTMLInputElement;
  box.addEventListener("change", () => set(box.checked));
  return h("label", { class: "ed-check", title: hint ?? "" }, box, h("span", { textContent: label }));
}

export function select<T extends string>(options: readonly (T | [T, string])[], value: T, set: Set<T>): HTMLSelectElement {
  const el = h(
    "select",
    {},
    ...options.map((o) => {
      const [v, label] = Array.isArray(o) ? o : [o, o];
      return h("option", { value: v, textContent: label, selected: v === value });
    }),
  ) as HTMLSelectElement;
  el.addEventListener("change", () => set(el.value as T));
  return el;
}

export function button(label: string, run: () => unknown, cls = "small"): HTMLButtonElement {
  const b = h("button", { type: "button", class: cls, textContent: label }) as HTMLButtonElement;
  b.addEventListener("click", () => void run());
  return b;
}

/** Sections the author opened or closed, by title, so a redraw keeps them that way. */
const opened = new Map<string, boolean>();

export function section(title: string, open: boolean, ...children: (HTMLElement | null | false)[]): HTMLDetailsElement {
  return keyedSection(title.replace(/:.*/, ""), title, open, ...children);
}

/** A section whose open state is remembered under its own key, not its title. */
export function keyedSection(key: string, title: string, open: boolean, ...children: (HTMLElement | null | false)[]): HTMLDetailsElement {
  const el = h("details", { class: "ed-section", open: opened.get(key) ?? open }, h("summary", { textContent: title }), ...children) as HTMLDetailsElement;
  el.addEventListener("toggle", () => opened.set(key, el.open));
  return el;
}

export const row = (...children: (HTMLElement | null | false | string)[]) => h("div", { class: "ed-row" }, ...children);
