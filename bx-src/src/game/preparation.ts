import type { MemberView, PlayerView } from "../engine/api";
import type { MemorizedSpellInput } from "../engine/bxapi";
import type { Game } from "./store";
import { h } from "./dom";

/** The engine accepts the whole day's list in one command. Each slot can
 * repeat another selection, including an arcane spell's reversed form. */
export function dailySlots(m: MemberView, v: PlayerView) {
  const copies = m.memorized_spells as unknown as MemorizedSpellInput[];
  return m.spell_slots.flatMap((count, i) => {
    if (!count) return [];
    const level = i + 1;
    const existing = copies.filter((c) => v.spell_levels[c.spell_id] === level);
    const spells = m.preparable_spells.filter((id) => v.spell_levels[id] === level);
    const choices = spells.flatMap((spell_id) => {
      const normal = { spell_id, reversed: false, name: v.spell_names[spell_id] ?? spell_id };
      const reverse = v.reversed_spell_names[spell_id];
      return reverse && m.spell_book.includes(spell_id) ? [normal, { spell_id, reversed: true, name: reverse + " (reversed)" }] : [normal];
    });
    const slots = Array.from({ length: count }, (_, n) => {
      if (!choices.length) return -1;
      const copy = existing[n];
      const index = choices.findIndex((c) => c.spell_id === (copy?.spell_id ?? spells[n % spells.length]) && c.reversed === !!copy?.reversed);
      return index;
    });
    return [{ level, choices, slots }];
  });
}

export function prepareForm(game: Game, m: MemberView): HTMLElement {
  const form = h("div", { class: "prepare" });
  const selections: (() => MemorizedSpellInput | undefined)[] = [];
  for (const { level, choices, slots } of dailySlots(m, game.view!)) {
    const row = h("fieldset", {}, h("legend", {}, `Level ${level} · ${slots.length} slot${slots.length === 1 ? "" : "s"}`));
    if (!choices.length) row.append(h("small", {}, "No spells known at this level. Check the spell book in View."));
    else
      slots.forEach((index, n) => {
        const pick = h(
          "select",
          { "aria-label": `${m.name}, level ${level}, slot ${n + 1}` },
          h("option", { value: "-1", textContent: "Leave empty" }),
          ...choices.map((choice, i) => h("option", { value: String(i), selected: i === index, textContent: choice.name })),
        );
        row.append(pick);
        selections.push(() => {
          const choice = choices[Number(pick.value)];
          return choice && { spell_id: choice.spell_id, reversed: choice.reversed };
        });
      });
    form.append(row);
  }
  if (selections.length) {
    const submit = h(
      "button",
      {
        type: "button",
        onclick: () => {
          const chosen = selections.flatMap((read) => read() ?? []);
          if (chosen.length) void game.send({ command_type: "prepare_spells", character_id: m.id, selections: chosen });
        },
      },
      "Prepare spells",
    );
    form.addEventListener("change", () => {
      submit.disabled = !selections.some((read) => read());
    });
    form.append(h("small", { class: "hint" }, "Replaces all prepared spells. Takes one hour. Rest before preparing again."), submit);
  }
  return form;
}

/** Only offer recording when the
 * engine says the class, book capacity and spell are compatible. */
export function bookStatus(m: MemberView, v: PlayerView, id: string, level = v.spell_levels[id]) {
  if (m.spell_book.includes(id)) return "Already in spell book";
  if (m.learnable_spells.includes(id)) return null;
  if (m.class_id !== "magic_user" && m.class_id !== "elf") return "No arcane spell book";
  if (level) {
    const capacity = m.spell_slots[level - 1] ?? 0;
    if (!capacity) return `No level ${level} slots yet`;
    if (m.spell_book.filter((sp) => v.spell_levels[sp] === level).length >= capacity) return `Level ${level} spell book full`;
  }
  return "Cannot learn this spell";
}
