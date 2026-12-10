// The play screen's side of a module's events: pages of text and dialog drawn over the viewport,
// with the speaker's portrait or a picture, buttons for choices, a text box for passwords, and a
// member picker for Who Tries. The event runtime waits on each until the player answers.
import { itemIcon } from "../art/items";
import { monsterSmallpic } from "../art/monsters";
import { type PcLook, pcPortrait } from "../art/pcs";
import type { MemberView } from "../engine/api";
import type { EventUI, Page } from "../module/runtime";
import type { Pic, Sidecar } from "../module/sidecar";
import { h } from "./dom";
import { GARBS, HAIRS, HAIR_COLOURS, ICON_COLOURS, SKINS, iconSvg, lookFor } from "./looks";

type Pending =
  | { kind: "page"; page: Page; done: (i: number) => void }
  | { kind: "input"; page: Page; done: (text: string) => void }
  | { kind: "pick"; page: Page; members: MemberView[]; done: (id: string) => void };

export class DialogUI implements EventUI {
  private pending: Pending | null = null;
  sidecar: Sidecar | null = null;

  /** Called whenever a page opens or closes, so the screen redraws. */
  constructor(private changed: () => void) {}

  get open() {
    return this.pending !== null;
  }

  page(page: Page) {
    return new Promise<number>((done) => this.show({ kind: "page", page, done }));
  }

  input(page: Page) {
    return new Promise<string>((done) => this.show({ kind: "input", page, done }));
  }

  pickMember(page: Page, members: MemberView[]) {
    return new Promise<string>((done) => this.show({ kind: "pick", page, members, done }));
  }

  private show(p: Pending) {
    this.pending = p;
    this.changed();
  }

  private finish<T>(done: (v: T) => void, v: T) {
    this.pending = null;
    done(v);
    this.changed();
  }

  /** Draw the open page into the scene panel. */
  draw(el: HTMLElement) {
    const p = this.pending;
    if (!p) return;
    el.hidden = false;
    el.className = "scene top event";
    const pg = p.page;
    const pic = pg.pic ? this.picture(pg.pic) : null;
    const words = h(
      "div",
      { class: "grow" },
      pg.title ? h("h2", { textContent: pg.title }) : null,
      pg.speaker ? h("p", { class: "speaker", textContent: pg.speaker }) : null,
      h("p", { class: "read", textContent: pg.speaker ? `“${pg.text}”` : pg.text }),
    );
    let controls: HTMLElement;
    if (p.kind === "page") {
      controls = h(
        "div",
        { class: "actions" },
        ...pg.buttons.map((b, i) => h("button", { type: "button", class: i === 0 && pg.buttons.length === 1 ? "primary" : "", textContent: b, onclick: () => this.finish(p.done, i) })),
      );
    } else if (p.kind === "input") {
      const box = h("input", { type: "text", "aria-label": "Your answer", autocomplete: "off" }) as HTMLInputElement;
      const say = () => this.finish(p.done, box.value);
      box.addEventListener("keydown", (e) => {
        if (e.key === "Enter") say();
      });
      controls = h("div", { class: "actions" }, box, h("button", { type: "button", class: "primary", textContent: pg.buttons[0] ?? "Answer", onclick: say }));
      queueMicrotask(() => box.focus());
    } else {
      controls = h(
        "div",
        { class: "actions pick" },
        ...p.members.map((m) => {
          const b = h("button", { type: "button", onclick: () => this.finish(p.done, m.id) });
          b.innerHTML = iconSvg(lookFor(m.name), m.class_id, 28);
          b.append(h("span", { textContent: m.name }));
          return b;
        }),
      );
    }
    el.replaceChildren(h("div", { class: "event-body" }, pic, words), controls);
    // The first button takes the keyboard, so Enter or Space moves the story on.
    if (p.kind !== "input") queueMicrotask(() => el.querySelector<HTMLButtonElement>(".actions button")?.focus());
  }

  private picture(pic: Pic): HTMLElement | null {
    const el = h("div", { class: "event-pic" });
    if ("npc" in pic) {
      const npc = this.sidecar?.npcs?.[pic.npc];
      const portrait = npc?.portrait;
      if (portrait && "monster" in portrait) el.innerHTML = monsterSmallpic(portrait.monster, "", 120, 120);
      else {
        const base = lookFor(npc?.name ?? pic.npc);
        const look: PcLook = {
          skin: portrait?.skin ?? SKINS[base.skin]!,
          hair: portrait?.hair ?? HAIR_COLOURS[base.hairColour]!,
          garb: portrait?.garb ?? GARBS[base.garb]!,
          icon: ICON_COLOURS[base.icon]!,
          style: (portrait?.style as PcLook["style"]) ?? HAIRS[base.hair]!,
          female: portrait?.female ?? !!base.female,
          classId: portrait?.class_id ?? "fighter",
        };
        el.innerHTML = pcPortrait(look, 96);
      }
    } else if ("monster" in pic) el.innerHTML = monsterSmallpic(pic.monster, "", 140, 105);
    else el.innerHTML = itemIcon(pic.item, { size: 72 });
    return el;
  }
}
