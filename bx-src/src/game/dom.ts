// A tiny element builder for the game screens.
type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown> & { dataset?: Record<string, string> };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { dataset, ...rest } = props;
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k in el) (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  if (dataset) Object.assign(el.dataset, dataset);
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * A button that runs an action, or stays disabled and shows why when `why` is a reason. Rules
 * refusals read as the button's tooltip and a short line under it.
 */
export function act(label: string, why: string | null, run: () => unknown, cls = "small"): HTMLElement {
  const b = h("button", { type: "button", class: cls, textContent: label, disabled: !!why, title: why ?? "" });
  b.addEventListener("click", () => void run());
  if (!why) return b;
  return h("span", { class: "with-why" }, b, h("span", { class: "why", textContent: why }));
}
